const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const { db, getCartDetails } = require('../db/database');
const { validateCheckoutPayload } = require('../utils/validators');
const { requireAuth } = require('../middleware/auth');
const { getSessionId } = require('../utils/sessions');

function formatOrderResponse(orderRow, itemRows) {
  return {
    orderId: orderRow.order_id,
    status: orderRow.status,
    createdAt: orderRow.created_at,
    customer: {
      fullName: orderRow.full_name,
      email: orderRow.email,
      phone: orderRow.phone,
      address: orderRow.address,
      city: orderRow.city,
      state: orderRow.state,
      postalCode: orderRow.postal_code,
      notes: orderRow.notes || '',
    },
    items: itemRows.map((item) => ({
      productId: item.product_id,
      name: item.product_name,
      price: item.unit_price,
      quantity: item.quantity,
      lineTotal: item.line_total,
    })),
    pricing: {
      subtotal: orderRow.subtotal,
      tax: orderRow.tax,
      shipping: orderRow.shipping,
      total: orderRow.total,
    },
    paymentStatus: orderRow.payment_status,
  };
}

// POST /api/orders (atomic SQLite transaction)
router.post('/', requireAuth, (req, res, next) => {
  try {
    const sessionId = getSessionId(req);
    const { isValid, errors } = validateCheckoutPayload(req.body);
    if (!isValid) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    const placeOrderTx = db.transaction(() => {
      const cartSummary = getCartDetails(sessionId);
      if (cartSummary.items.length === 0) {
        const err = new Error('Cannot place an order with an empty cart.');
        err.statusCode = 400;
        throw err;
      }

      // Verify sufficient stock for every line item
      const checkStock = db.prepare('SELECT stock, name FROM products WHERE id = ?');
      const decrementStock = db.prepare(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
      );

      for (const item of cartSummary.items) {
        const product = checkStock.get(item.productId);
        if (!product || product.stock < item.quantity) {
          const err = new Error(
            `Insufficient stock for "${item.name}". Available: ${product ? product.stock : 0}.`
          );
          err.statusCode = 400;
          throw err;
        }
      }

      const orderId = `ZTW-${uuidv4().slice(0, 8).toUpperCase()}`;
      const paymentStatus = 'NOT_REQUIRED (Out of Scope)';
      const createdAt = new Date().toISOString();

      db.prepare(`
        INSERT INTO orders (
          order_id, session_id, status, full_name, email, phone,
          address, city, state, postal_code, notes,
          subtotal, tax, shipping, total, payment_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        sessionId,
        'CONFIRMED',
        req.body.fullName.trim(),
        req.body.email.trim(),
        req.body.phone.trim(),
        req.body.address.trim(),
        req.body.city.trim(),
        req.body.state.trim(),
        req.body.postalCode.trim(),
        (req.body.notes || '').trim(),
        cartSummary.subtotal,
        cartSummary.tax,
        cartSummary.shipping,
        cartSummary.total,
        paymentStatus,
        createdAt
      );

      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const item of cartSummary.items) {
        insertOrderItem.run(
          orderId,
          item.productId,
          item.name,
          item.price,
          item.quantity,
          item.lineTotal
        );
        decrementStock.run(item.quantity, item.productId, item.quantity);
      }

      // Clear session cart atomically
      db.prepare('DELETE FROM cart_items WHERE session_id = ?').run(sessionId);

      return orderId;
    });

    const orderId = placeOrderTx();
    const orderRow = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
    const itemRows = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

    res.status(201).json(formatOrderResponse(orderRow, itemRows));
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:orderId
router.get('/:orderId', (req, res) => {
  const orderRow = db
    .prepare('SELECT * FROM orders WHERE order_id = ? AND session_id = ?')
    .get(req.params.orderId, getSessionId(req));

  if (!orderRow) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ?')
    .all(req.params.orderId);

  res.json(formatOrderResponse(orderRow, itemRows));
});

module.exports = router;

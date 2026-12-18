const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const { getCartDetails, query, withTransaction } = require('../db/database');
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

// POST /api/orders (atomic PostgreSQL transaction)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const sessionId = getSessionId(req);
    const { isValid, errors } = validateCheckoutPayload(req.body);
    if (!isValid) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    const orderId = await withTransaction(async (client) => {
      const cartSummary = await getCartDetails(sessionId, client);
      if (cartSummary.items.length === 0) {
        const err = new Error('Cannot place an order with an empty cart.');
        err.statusCode = 400;
        throw err;
      }

      for (const item of cartSummary.items) {
        const { rows } = await client.query(
          'SELECT stock, name FROM products WHERE id = $1 FOR UPDATE',
          [item.productId]
        );
        const product = rows[0];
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
      const createdAt = new Date();

      await client.query(`
        INSERT INTO orders (
          order_id, session_id, status, full_name, email, phone,
          address, city, state, postal_code, notes,
          subtotal, tax, shipping, total, payment_status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      `, [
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
      ]);

      for (const item of cartSummary.items) {
        await client.query(`
          INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
          VALUES ($1, $2, $3, $4, $5, $6)
        `, [
          orderId,
          item.productId,
          item.name,
          item.price,
          item.quantity,
          item.lineTotal,
        ]);
        const updated = await client.query(
          'UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1',
          [item.quantity, item.productId]
        );
        if (updated.rowCount !== 1) {
          const err = new Error(`Insufficient stock for "${item.name}".`);
          err.statusCode = 400;
          throw err;
        }
      }

      await client.query('DELETE FROM cart_items WHERE session_id = $1', [sessionId]);
      return orderId;
    });

    const { rows: orderRows } = await query(
      'SELECT * FROM orders WHERE order_id = $1',
      [orderId]
    );
    const { rows: itemRows } = await query(
      'SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC',
      [orderId]
    );

    res.status(201).json(formatOrderResponse(orderRows[0], itemRows));
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:orderId
router.get('/:orderId', async (req, res, next) => {
  try {
    const { rows: orderRows } = await query(
      'SELECT * FROM orders WHERE order_id = $1 AND session_id = $2',
      [req.params.orderId, getSessionId(req)]
    );
    const orderRow = orderRows[0];

    if (!orderRow) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const { rows: itemRows } = await query(
      'SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC',
      [req.params.orderId]
    );

    res.json(formatOrderResponse(orderRow, itemRows));
  } catch (error) {
    next(error);
  }
});

module.exports = router;

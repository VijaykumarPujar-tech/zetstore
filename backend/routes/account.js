const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { validateProfilePayload } = require('../utils/validators');
const CANCELLATION_WINDOW_MS = 60 * 60 * 1000;

function getPublicProfile(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    postalCode: user.postalCode || '',
    createdAt: user.createdAt,
  };
}

router.get('/profile', (req, res) => {
  res.json({ user: getPublicProfile(req.user) });
});

router.patch('/profile', (req, res) => {
  const { isValid, errors, profile } = validateProfilePayload(req.body || {});
  if (!isValid) {
    return res.status(400).json({ error: 'Please correct the highlighted fields.', details: errors });
  }

  db.prepare(`
    UPDATE users
    SET full_name = ?, phone = ?, address = ?, city = ?, state = ?, postal_code = ?
    WHERE id = ?
  `).run(
    profile.fullName,
    profile.phone,
    profile.address,
    profile.city,
    profile.state,
    profile.postalCode,
    req.user.id
  );

  res.json({
    user: getPublicProfile({
      ...req.user,
      ...profile,
    }),
  });
});

router.get('/orders', (req, res) => {
  const requestedOffset = Number(req.query.offset);
  const offset = Number.isInteger(requestedOffset) && requestedOffset >= 0
    ? requestedOffset
    : 0;
  const pageSize = 20;
  const sessionId = `user_${req.user.id}`;
  const resultRows = db.prepare(`
    SELECT order_id AS orderId, status, created_at AS createdAt,
           full_name AS fullName, email, phone, address, city, state,
           postal_code AS postalCode, notes, subtotal, tax, shipping, total,
           payment_status AS paymentStatus
    FROM orders
    WHERE session_id = ?
    ORDER BY datetime(created_at) DESC, order_id DESC
    LIMIT ? OFFSET ?
  `).all(sessionId, pageSize + 1, offset);
  const hasMore = resultRows.length > pageSize;
  const orderRows = resultRows.slice(0, pageSize);

  const orders = orderRows.map((row) => ({
    orderId: row.orderId,
    status: row.status,
    createdAt: row.createdAt,
    cancellableUntil: row.status === 'CONFIRMED' && Number.isFinite(Date.parse(row.createdAt))
      ? new Date(Date.parse(row.createdAt) + CANCELLATION_WINDOW_MS).toISOString()
      : null,
    customer: {
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      address: row.address,
      city: row.city,
      state: row.state,
      postalCode: row.postalCode,
      notes: row.notes || '',
    },
    items: [],
    pricing: {
      subtotal: row.subtotal,
      tax: row.tax,
      shipping: row.shipping,
      total: row.total,
    },
    paymentStatus: row.paymentStatus,
  }));
  const orderIndexes = new Map(orders.map((order, index) => [order.orderId, index]));

  if (orders.length > 0) {
    const placeholders = orders.map(() => '?').join(', ');
    const itemRows = db.prepare(`
      SELECT order_id AS orderId, product_id AS productId,
             product_name AS name, unit_price AS price,
             quantity, line_total AS lineTotal
      FROM order_items
      WHERE order_id IN (${placeholders})
      ORDER BY id ASC
    `).all(...orders.map((order) => order.orderId));

    for (const item of itemRows) {
      orders[orderIndexes.get(item.orderId)].items.push({
        productId: item.productId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
      });
    }
  }

  res.json({
    orders,
    hasMore,
    nextOffset: offset + orders.length,
  });
});

router.post('/orders/:orderId/cancel', (req, res, next) => {
  try {
    const cancelOrder = db.transaction(() => {
      const order = db.prepare(`
        SELECT order_id AS orderId, status, created_at AS createdAt
        FROM orders
        WHERE order_id = ? AND session_id = ?
      `).get(req.params.orderId, `user_${req.user.id}`);

      if (!order) {
        return { status: 404, error: 'Order not found.' };
      }
      if (order.status !== 'CONFIRMED') {
        return { status: 409, error: 'This order can no longer be cancelled.' };
      }

      const placedAt = Date.parse(order.createdAt);
      if (!Number.isFinite(placedAt) || Date.now() >= placedAt + CANCELLATION_WINDOW_MS) {
        return { status: 409, error: 'The one-hour cancellation window has expired.' };
      }

      const updated = db.prepare(`
        UPDATE orders SET status = 'CANCELLED'
        WHERE order_id = ? AND session_id = ? AND status = 'CONFIRMED'
      `).run(order.orderId, `user_${req.user.id}`);
      if (updated.changes !== 1) {
        return { status: 409, error: 'This order can no longer be cancelled.' };
      }

      const items = db.prepare(
        'SELECT product_id AS productId, quantity FROM order_items WHERE order_id = ?'
      ).all(order.orderId);
      const restock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
      for (const item of items) {
        if (restock.run(item.quantity, item.productId).changes !== 1) {
          throw new Error(`Could not restore stock for product ${item.productId}.`);
        }
      }

      return {
        status: 200,
        orderId: order.orderId,
        orderStatus: 'CANCELLED',
        message: 'Order cancelled successfully. Items have been returned to stock.',
      };
    });

    const result = cancelOrder();
    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.delete('/orders/:orderId', (req, res) => {
  const result = db.prepare(
    'DELETE FROM orders WHERE order_id = ? AND session_id = ?'
  ).run(req.params.orderId, `user_${req.user.id}`);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  res.json({ message: 'Order deleted from purchase history.' });
});

module.exports = router;

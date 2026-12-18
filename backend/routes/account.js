const express = require('express');
const router = express.Router();
const { query, withTransaction } = require('../db/database');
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

router.patch('/profile', async (req, res, next) => {
  try {
    const { isValid, errors, profile } = validateProfilePayload(req.body || {});
    if (!isValid) {
      return res.status(400).json({ error: 'Please correct the highlighted fields.', details: errors });
    }

    await query(`
      UPDATE users
      SET full_name = $1, phone = $2, address = $3, city = $4, state = $5, postal_code = $6
      WHERE id = $7
    `, [
      profile.fullName,
      profile.phone,
      profile.address,
      profile.city,
      profile.state,
      profile.postalCode,
      req.user.id,
    ]);

    res.json({
      user: getPublicProfile({
        ...req.user,
        ...profile,
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const requestedOffset = Number(req.query.offset);
    const offset = Number.isInteger(requestedOffset) && requestedOffset >= 0
      ? requestedOffset
      : 0;
    const pageSize = 20;
    const sessionId = `user_${req.user.id}`;
    const { rows: resultRows } = await query(`
      SELECT order_id AS "orderId", status, created_at AS "createdAt",
             full_name AS "fullName", email, phone, address, city, state,
             postal_code AS "postalCode", notes, subtotal, tax, shipping, total,
             payment_status AS "paymentStatus"
      FROM orders
      WHERE session_id = $1
      ORDER BY created_at DESC, order_id DESC
      LIMIT $2 OFFSET $3
    `, [sessionId, pageSize + 1, offset]);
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
        subtotal: Number(row.subtotal),
        tax: Number(row.tax),
        shipping: Number(row.shipping),
        total: Number(row.total),
      },
      paymentStatus: row.paymentStatus,
    }));
    const orderIndexes = new Map(orders.map((order, index) => [order.orderId, index]));

    if (orders.length > 0) {
      const { rows: itemRows } = await query(`
        SELECT order_id AS "orderId", product_id AS "productId",
               product_name AS name, unit_price AS price,
               quantity, line_total AS "lineTotal"
        FROM order_items
        WHERE order_id = ANY($1::text[])
        ORDER BY id ASC
      `, [orders.map((order) => order.orderId)]);

      for (const item of itemRows) {
        orders[orderIndexes.get(item.orderId)].items.push({
          productId: item.productId,
          name: item.name,
          price: Number(item.price),
          quantity: item.quantity,
          lineTotal: Number(item.lineTotal),
        });
      }
    }

    res.json({
      orders,
      hasMore,
      nextOffset: offset + orders.length,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/orders/:orderId/cancel', async (req, res, next) => {
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(`
        SELECT order_id AS "orderId", status, created_at AS "createdAt"
        FROM orders
        WHERE order_id = $1 AND session_id = $2
        FOR UPDATE
      `, [req.params.orderId, `user_${req.user.id}`]);
      const order = rows[0];

      if (!order) {
        return { status: 404, error: 'Order not found.' };
      }
      if (order.status !== 'CONFIRMED') {
        return { status: 409, error: 'This order can no longer be cancelled.' };
      }

      const placedAt = new Date(order.createdAt).getTime();
      if (!Number.isFinite(placedAt) || Date.now() >= placedAt + CANCELLATION_WINDOW_MS) {
        return { status: 409, error: 'The one-hour cancellation window has expired.' };
      }

      const updated = await client.query(`
        UPDATE orders SET status = 'CANCELLED'
        WHERE order_id = $1 AND session_id = $2 AND status = 'CONFIRMED'
      `, [order.orderId, `user_${req.user.id}`]);
      if (updated.rowCount !== 1) {
        return { status: 409, error: 'This order can no longer be cancelled.' };
      }

      const { rows: items } = await client.query(
        'SELECT product_id AS "productId", quantity FROM order_items WHERE order_id = $1',
        [order.orderId]
      );
      for (const item of items) {
        const restock = await client.query(
          'UPDATE products SET stock = stock + $1 WHERE id = $2',
          [item.quantity, item.productId]
        );
        if (restock.rowCount !== 1) {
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

    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.delete('/orders/:orderId', async (req, res, next) => {
  try {
    const result = await query(
      'DELETE FROM orders WHERE order_id = $1 AND session_id = $2',
      [req.params.orderId, `user_${req.user.id}`]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    res.json({ message: 'Order deleted from purchase history.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

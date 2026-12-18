const express = require('express');
const router = express.Router();
const { getCartDetails, query, withTransaction } = require('../db/database');
const { getSessionId } = require('../utils/sessions');

// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    res.json(await getCartDetails(getSessionId(req)));
  } catch (error) {
    next(error);
  }
});

// POST /api/cart/items { productId, quantity }
router.post('/items', async (req, res, next) => {
  const sessionId = getSessionId(req);
  const { productId, quantity = 1 } = req.body || {};
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Quantity must be a positive integer.' });
  }

  try {
    const result = await withTransaction(async (client) => {
      const { rows: products } = await client.query(
        'SELECT id, stock FROM products WHERE id = $1 FOR UPDATE',
        [productId]
      );
      const product = products[0];
      if (!product) {
        return { status: 404, error: 'Product not found.' };
      }

      const { rows: existingRows } = await client.query(
        'SELECT quantity FROM cart_items WHERE session_id = $1 AND product_id = $2 FOR UPDATE',
        [sessionId, productId]
      );
      const newQuantity = (existingRows[0]?.quantity || 0) + qty;
      if (newQuantity > product.stock) {
        return {
          status: 400,
          error: `Only ${product.stock} units available in stock.`,
        };
      }

      await client.query(`
        INSERT INTO cart_items (session_id, product_id, quantity)
        VALUES ($1, $2, $3)
        ON CONFLICT (session_id, product_id) DO UPDATE SET
          quantity = EXCLUDED.quantity,
          updated_at = CURRENT_TIMESTAMP
      `, [sessionId, productId, newQuantity]);
      return { status: 200 };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(await getCartDetails(sessionId));
  } catch (error) {
    next(error);
  }
});

// PATCH /api/cart/items/:productId { quantity }
router.patch('/items/:productId', async (req, res, next) => {
  const sessionId = getSessionId(req);
  const { productId } = req.params;
  const qty = Number(req.body.quantity);

  if (!Number.isInteger(qty) || qty < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer.' });
  }

  try {
    const result = await withTransaction(async (client) => {
      const { rows: existingRows } = await client.query(
        'SELECT quantity FROM cart_items WHERE session_id = $1 AND product_id = $2 FOR UPDATE',
        [sessionId, productId]
      );
      if (existingRows.length === 0) {
        return { status: 404, error: 'Item not found in cart.' };
      }

      if (qty === 0) {
        await client.query(
          'DELETE FROM cart_items WHERE session_id = $1 AND product_id = $2',
          [sessionId, productId]
        );
        return { status: 200 };
      }

      const { rows: products } = await client.query(
        'SELECT stock FROM products WHERE id = $1 FOR UPDATE',
        [productId]
      );
      const product = products[0];
      if (!product || qty > product.stock) {
        return {
          status: 400,
          error: `Only ${product ? product.stock : 0} units available in stock.`,
        };
      }
      await client.query(`
        UPDATE cart_items
        SET quantity = $1, updated_at = CURRENT_TIMESTAMP
        WHERE session_id = $2 AND product_id = $3
      `, [qty, sessionId, productId]);
      return { status: 200 };
    });

    if (result.status !== 200) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(await getCartDetails(sessionId));
  } catch (error) {
    next(error);
  }
});

// DELETE /api/cart/items/:productId
router.delete('/items/:productId', async (req, res, next) => {
  try {
    const sessionId = getSessionId(req);
    await query(
      'DELETE FROM cart_items WHERE session_id = $1 AND product_id = $2',
      [sessionId, req.params.productId]
    );
    res.json(await getCartDetails(sessionId));
  } catch (error) {
    next(error);
  }
});

module.exports = router;

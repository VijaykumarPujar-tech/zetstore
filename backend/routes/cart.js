const express = require('express');
const router = express.Router();
const { db, getCartDetails } = require('../db/database');
const { getSessionId } = require('../utils/sessions');

// GET /api/cart
router.get('/', (req, res) => {
  res.json(getCartDetails(getSessionId(req)));
});

// POST /api/cart/items { productId, quantity }
router.post('/items', (req, res) => {
  const sessionId = getSessionId(req);
  const { productId, quantity = 1 } = req.body;

  const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Quantity must be a positive integer.' });
  }

  const existing = db
    .prepare('SELECT quantity FROM cart_items WHERE session_id = ? AND product_id = ?')
    .get(sessionId, productId);

  const newQuantity = existing ? existing.quantity + qty : qty;
  if (newQuantity > product.stock) {
    return res
      .status(400)
      .json({ error: `Only ${product.stock} units available in stock.` });
  }

  if (existing) {
    db.prepare(
      'UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND product_id = ?'
    ).run(newQuantity, sessionId, productId);
  } else {
    db.prepare(
      'INSERT INTO cart_items (session_id, product_id, quantity) VALUES (?, ?, ?)'
    ).run(sessionId, productId, qty);
  }

  res.status(200).json(getCartDetails(sessionId));
});

// PATCH /api/cart/items/:productId { quantity }
router.patch('/items/:productId', (req, res) => {
  const sessionId = getSessionId(req);
  const { productId } = req.params;
  const qty = Number(req.body.quantity);

  if (!Number.isInteger(qty) || qty < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer.' });
  }

  const existing = db
    .prepare('SELECT quantity FROM cart_items WHERE session_id = ? AND product_id = ?')
    .get(sessionId, productId);

  if (!existing) {
    return res.status(404).json({ error: 'Item not found in cart.' });
  }

  if (qty === 0) {
    db.prepare('DELETE FROM cart_items WHERE session_id = ? AND product_id = ?').run(
      sessionId,
      productId
    );
  } else {
    const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId);
    if (!product || qty > product.stock) {
      return res
        .status(400)
        .json({ error: `Only ${product ? product.stock : 0} units available in stock.` });
    }
    db.prepare(
      'UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ? AND product_id = ?'
    ).run(qty, sessionId, productId);
  }

  res.json(getCartDetails(sessionId));
});

// DELETE /api/cart/items/:productId
router.delete('/items/:productId', (req, res) => {
  const sessionId = getSessionId(req);
  db.prepare('DELETE FROM cart_items WHERE session_id = ? AND product_id = ?').run(
    sessionId,
    req.params.productId
  );
  res.json(getCartDetails(sessionId));
});

module.exports = router;

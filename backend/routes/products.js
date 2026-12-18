const express = require('express');
const router = express.Router();
const { db } = require('../db/database');

function parseProduct(row) {
  return {
    ...row,
    specs: JSON.parse(row.specs || '{}'),
  };
}

// GET /api/products?search=&category=
router.get('/', (req, res) => {
  const { search = '', category = '' } = req.query;
  const conditions = [];
  const params = [];

  if (category && category !== 'All') {
    conditions.push('LOWER(category) = LOWER(?)');
    params.push(category.trim());
  }

  if (search.trim()) {
    conditions.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ?)');
    const pattern = `%${search.trim().toLowerCase()}%`;
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT id, name, category, price, stock, image, description, specs FROM products ${whereClause} ORDER BY id ASC`)
    .all(...params);

  const categoryRows = db.prepare('SELECT DISTINCT category FROM products ORDER BY category ASC').all();
  const categories = ['All', ...categoryRows.map((r) => r.category)];

  res.json({ products: rows.map(parseProduct), categories });
});

// GET /api/products/:id
router.get('/:id', (req, res) => {
  const row = db
    .prepare('SELECT id, name, category, price, stock, image, description, specs FROM products WHERE id = ?')
    .get(req.params.id);

  if (!row) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  res.json(parseProduct(row));
});

module.exports = router;

const express = require('express');
const router = express.Router();
const { query } = require('../db/database');

function parseProduct(row) {
  return {
    ...row,
    specs: typeof row.specs === 'string' ? JSON.parse(row.specs || '{}') : row.specs,
  };
}

// GET /api/products?search=&category=
router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const conditions = [];
    const params = [];

    if (category && category !== 'All') {
      params.push(category);
      conditions.push(`LOWER(category) = LOWER($${params.length})`);
    }

    if (search) {
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
      conditions.push(
        `(name ILIKE $${params.length - 1} OR description ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT id, name, category, price, stock, image, description, specs
       FROM products ${whereClause} ORDER BY id ASC`,
      params
    );
    const categoryResult = await query(
      'SELECT DISTINCT category FROM products ORDER BY category ASC'
    );
    const categories = ['All', ...categoryResult.rows.map((row) => row.category)];

    res.json({ products: rows.map(parseProduct), categories });
  } catch (error) {
    next(error);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT id, name, category, price, stock, image, description, specs FROM products WHERE id = $1',
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json(parseProduct(rows[0]));
  } catch (error) {
    next(error);
  }
});

module.exports = router;

const crypto = require('crypto');
const { promisify } = require('util');
const { v4: uuidv4 } = require('uuid');
const express = require('express');
const { db } = require('../db/database');
const { hashToken, requireAuth } = require('../middleware/auth');

const router = express.Router();
const scrypt = promisify(crypto.scrypt);
const PASSWORD_BYTES = 64;
const PASSWORD_MAX_LENGTH = 128;
const SESSION_DAYS = 30;
const DUMMY_SALT = 'zetstore-invalid-user-salt';
const DUMMY_HASH = Buffer.alloc(PASSWORD_BYTES);

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    postalCode: user.postalCode || '',
    createdAt: user.createdAt || null,
  };
}

async function passwordHash(password, salt) {
  return scrypt(password, salt, PASSWORD_BYTES);
}

async function verifyPassword(password, salt, expectedHash) {
  const actualHash = await passwordHash(password, salt);
  const expected = expectedHash ? Buffer.from(expectedHash, 'hex') : DUMMY_HASH;
  return crypto.timingSafeEqual(actualHash, expected);
}

function getGuestSessionId(req) {
  const sessionId = req.get('x-session-id');
  return sessionId && sessionId.length <= 128 && !sessionId.startsWith('user_')
    ? sessionId
    : 'default-session';
}

function mergeGuestCart(guestSessionId, userId) {
  const userSessionId = `user_${userId}`;
  if (guestSessionId === userSessionId) return;

  const merge = db.transaction(() => {
    const guestItems = db.prepare(`
      SELECT c.product_id AS productId, c.quantity, p.stock
      FROM cart_items c
      JOIN products p ON p.id = c.product_id
      WHERE c.session_id = ?
    `).all(guestSessionId);
    const getExisting = db.prepare(
      'SELECT quantity FROM cart_items WHERE session_id = ? AND product_id = ?'
    );
    const upsert = db.prepare(`
      INSERT INTO cart_items (session_id, product_id, quantity)
      VALUES (?, ?, ?)
      ON CONFLICT(session_id, product_id) DO UPDATE SET
        quantity = excluded.quantity,
        updated_at = CURRENT_TIMESTAMP
    `);
    const removeItem = db.prepare(
      'DELETE FROM cart_items WHERE session_id = ? AND product_id = ?'
    );

    for (const item of guestItems) {
      if (item.stock === 0) {
        removeItem.run(userSessionId, item.productId);
        continue;
      }
      const existing = getExisting.get(userSessionId, item.productId);
      const quantity = Math.min(item.stock, item.quantity + (existing?.quantity || 0));
      upsert.run(userSessionId, item.productId, quantity);
    }
    db.prepare('UPDATE orders SET session_id = ? WHERE session_id = ?')
      .run(userSessionId, guestSessionId);
    db.prepare('DELETE FROM cart_items WHERE session_id = ?').run(guestSessionId);
  });

  merge();
}

function issueSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
  db.prepare('DELETE FROM auth_sessions WHERE expires_at <= CURRENT_TIMESTAMP').run();
  db.prepare(
    'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'
  ).run(hashToken(token), userId, expiresAt);
  return token;
}

router.post('/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const errors = {};

    if (fullName.length < 2 || fullName.length > 100) {
      errors.fullName = 'Enter a name between 2 and 100 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      errors.email = 'Enter a valid email address.';
    }
    if (password.length < 8 || password.length > PASSWORD_MAX_LENGTH) {
      errors.password = `Password must be between 8 and ${PASSWORD_MAX_LENGTH} characters.`;
    }
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: 'Please correct the highlighted fields.', details: errors });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        details: { email: 'This email is already registered.' },
      });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await passwordHash(password, salt)).toString('hex');
    const userId = uuidv4();
    try {
      db.prepare(`
        INSERT INTO users (id, full_name, email, password_hash, password_salt)
        VALUES (?, ?, ?, ?, ?)
      `).run(userId, fullName, email, hash, salt);
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({
          error: 'An account with this email already exists.',
          details: { email: 'This email is already registered.' },
        });
      }
      throw err;
    }

    const user = db.prepare(`
      SELECT id, full_name AS fullName, email, phone, address, city, state,
             postal_code AS postalCode, created_at AS createdAt
      FROM users WHERE id = ?
    `).get(userId);
    mergeGuestCart(getGuestSessionId(req), user.id);
    const token = issueSession(user.id);
    res.status(201).json({ user: publicUser(user), token });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const passwordTooLong = password.length > PASSWORD_MAX_LENGTH;
    const userRow = db.prepare(`
      SELECT id, full_name AS fullName, email, phone, address, city, state,
             postal_code AS postalCode, created_at AS createdAt,
             password_hash AS passwordHash, password_salt AS passwordSalt
      FROM users
      WHERE email = ?
    `).get(email);
    const validPassword = await verifyPassword(
      password.slice(0, PASSWORD_MAX_LENGTH),
      userRow ? userRow.passwordSalt : DUMMY_SALT,
      userRow ? userRow.passwordHash : null
    );

    if (!userRow || !validPassword || passwordTooLong) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const user = publicUser(userRow);
    mergeGuestCart(getGuestSessionId(req), user.id);
    const token = issueSession(user.id);
    res.json({ user, token });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post('/logout', requireAuth, (req, res) => {
  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(req.authTokenHash);
  res.json({ message: 'Signed out successfully.' });
});

module.exports = router;

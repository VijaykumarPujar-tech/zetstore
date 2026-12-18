const crypto = require('crypto');
const { promisify } = require('util');
const { v4: uuidv4 } = require('uuid');
const express = require('express');
const { query, withTransaction } = require('../db/database');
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

async function mergeGuestCart(client, guestSessionId, userId) {
  const userSessionId = `user_${userId}`;
  if (guestSessionId === userSessionId) return;

  const { rows: guestItems } = await client.query(`
    SELECT c.product_id AS "productId", c.quantity, p.stock
    FROM cart_items c
    JOIN products p ON p.id = c.product_id
    WHERE c.session_id = $1
  `, [guestSessionId]);

  for (const item of guestItems) {
    if (item.stock === 0) {
      await client.query(
        'DELETE FROM cart_items WHERE session_id = $1 AND product_id = $2',
        [userSessionId, item.productId]
      );
      continue;
    }

    const { rows: existingRows } = await client.query(
      'SELECT quantity FROM cart_items WHERE session_id = $1 AND product_id = $2',
      [userSessionId, item.productId]
    );
    const quantity = Math.min(
      item.stock,
      item.quantity + (existingRows[0]?.quantity || 0)
    );
    await client.query(`
      INSERT INTO cart_items (session_id, product_id, quantity)
      VALUES ($1, $2, $3)
      ON CONFLICT (session_id, product_id) DO UPDATE SET
        quantity = EXCLUDED.quantity,
        updated_at = CURRENT_TIMESTAMP
    `, [userSessionId, item.productId, quantity]);
  }

  await client.query(
    'UPDATE orders SET session_id = $1 WHERE session_id = $2',
    [userSessionId, guestSessionId]
  );
  await client.query('DELETE FROM cart_items WHERE session_id = $1', [guestSessionId]);
}

async function issueSession(client, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await client.query('DELETE FROM auth_sessions WHERE expires_at <= CURRENT_TIMESTAMP');
  await client.query(
    'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [hashToken(token), userId, expiresAt]
  );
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

    const { rows: existingRows } = await query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );
    if (existingRows.length > 0) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        details: { email: 'This email is already registered.' },
      });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await passwordHash(password, salt)).toString('hex');
    const userId = uuidv4();
    try {
      const { user, token } = await withTransaction(async (client) => {
        const { rows } = await client.query(`
        INSERT INTO users (id, full_name, email, password_hash, password_salt)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, full_name AS "fullName", email, phone, address, city, state,
                  postal_code AS "postalCode", created_at AS "createdAt"
      `, [userId, fullName, email, hash, salt]);
        const createdUser = rows[0];
        await mergeGuestCart(client, getGuestSessionId(req), createdUser.id);
        const sessionToken = await issueSession(client, createdUser.id);
        return { user: createdUser, token: sessionToken };
      });
      res.status(201).json({ user: publicUser(user), token });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({
          error: 'An account with this email already exists.',
          details: { email: 'This email is already registered.' },
        });
      }
      throw err;
    }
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
    const { rows } = await query(`
      SELECT id, full_name AS "fullName", email, phone, address, city, state,
             postal_code AS "postalCode", created_at AS "createdAt",
             password_hash AS "passwordHash", password_salt AS "passwordSalt"
      FROM users
      WHERE email = $1
    `, [email]);
    const userRow = rows[0];
    const validPassword = await verifyPassword(
      password.slice(0, PASSWORD_MAX_LENGTH),
      userRow ? userRow.passwordSalt : DUMMY_SALT,
      userRow ? userRow.passwordHash : null
    );

    if (!userRow || !validPassword || passwordTooLong) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const user = publicUser(userRow);
    const token = await withTransaction(async (client) => {
      await mergeGuestCart(client, getGuestSessionId(req), user.id);
      return issueSession(client, user.id);
    });
    res.json({ user, token });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await query('DELETE FROM auth_sessions WHERE token_hash = $1', [req.authTokenHash]);
    res.json({ message: 'Signed out successfully.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

const crypto = require('crypto');
const { db } = require('../db/database');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function optionalAuth(req, res, next) {
  const authorization = req.get('authorization');
  if (!authorization) {
    req.user = null;
    return next();
  }

  const match = authorization.match(/^Bearer ([A-Za-z0-9_-]+)$/);
  if (!match) {
    return res.status(401).json({ error: 'Your sign-in session is invalid. Please sign in again.' });
  }

  const tokenHash = hashToken(match[1]);
  const session = db
    .prepare(`
      SELECT u.id, u.full_name AS fullName, u.email, u.phone, u.address,
             u.city, u.state, u.postal_code AS postalCode,
             u.created_at AS createdAt, s.token_hash AS tokenHash
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP
    `)
    .get(tokenHash);

  if (!session) {
    return res.status(401).json({ error: 'Your sign-in session has expired. Please sign in again.' });
  }

  req.user = {
    id: session.id,
    fullName: session.fullName,
    email: session.email,
    phone: session.phone,
    address: session.address,
    city: session.city,
    state: session.state,
    postalCode: session.postalCode,
    createdAt: session.createdAt,
  };
  req.authTokenHash = session.tokenHash;
  next();
}

function requireAuth(req, res, next) {
  optionalAuth(req, res, (err) => {
    if (err) return next(err);
    if (!req.user) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    next();
  });
}

module.exports = { hashToken, optionalAuth, requireAuth };

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { db, dbPath } = require('./db/database');
const authRouter = require('./routes/auth');
const accountRouter = require('./routes/account');
const productsRouter = require('./routes/products');
const cartRouter = require('./routes/cart');
const ordersRouter = require('./routes/orders');
const errorHandler = require('./middleware/errorHandler');
const { optionalAuth, requireAuth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5000;
const developmentOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
  : process.env.NODE_ENV === 'production' ? [] : developmentOrigins;

app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.includes(origin));
  },
}));
app.use(express.json({ limit: '100kb' }));

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});
app.use(['/api/auth/login', '/api/auth/register'], authRateLimit);

// Health check for deployment platforms (Render/Railway)
app.get('/api/health', (req, res) => {
  const dbCheck = db.prepare('SELECT 1 as ok').get();
  res.json({
    status: 'ok',
    database: dbCheck.ok === 1 ? 'connected' : 'error',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/account', requireAuth, accountRouter);
app.use('/api/products', productsRouter);
app.use('/api/cart', optionalAuth);
app.use('/api/cart', cartRouter);
app.use('/api/orders', optionalAuth);
app.use('/api/orders', ordersRouter);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} (SQLite: ${dbPath})`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing the server.`);

  const timeout = setTimeout(() => {
    console.error('Graceful shutdown timed out.');
    if (db.open) db.close();
    process.exit(1);
  }, 10000);
  timeout.unref();

  server.close((error) => {
    clearTimeout(timeout);
    if (db.open) db.close();
    if (error) {
      console.error('Error while closing the server:', error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

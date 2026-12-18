require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const {
  closeDatabase,
  initializeDatabase,
  pool,
} = require('./db/database');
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
app.get('/api/health', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT 1 AS ok');
    res.json({
      status: 'ok',
      database: rows[0].ok === 1 ? 'connected' : 'error',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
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

let server;
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing the server.`);

  const timeout = setTimeout(() => {
    console.error('Graceful shutdown timed out.');
    process.exit(1);
  }, 10000);
  timeout.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await closeDatabase();
    clearTimeout(timeout);
  } catch (error) {
    clearTimeout(timeout);
    console.error('Error while closing the server:', error);
    process.exitCode = 1;
  }
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

async function start() {
  await initializeDatabase();
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT} (PostgreSQL connected).`);
  });
}

start().catch(async (error) => {
  console.error('Failed to initialize the server:', error);
  try {
    await closeDatabase();
  } catch (closeError) {
    console.error('Failed to close PostgreSQL pool after startup error:', closeError);
  }
  process.exitCode = 1;
});

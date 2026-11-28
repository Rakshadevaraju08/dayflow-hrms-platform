const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const AppError = require('./utils/AppError');
const errorHandler = require('./middleware/errorHandler');
const { globalLimiter } = require('./middleware/rateLimiters');
const { AVATARS_DIR, ensureUploadDirs } = require('./middleware/upload');
const routes = require('./routes');

ensureUploadDirs();

const app = express();
const allowedOrigins = new Set([
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174'
].filter(Boolean));

// Security headers (allow cross-origin embedding for public avatar images)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS allowlist
const configuredOrigins = env.FRONTEND_URL
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const isLocalDevelopmentOrigin = (origin) =>
  !env.isProduction &&
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);

const devOrigins = env.isProduction
  ? []
  : [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ];

const allowedOrigins = new Set([...configuredOrigins, ...devOrigins]);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without Origin header (e.g. curl, server-to-server)
      if (!origin || allowedOrigins.has(origin) || isLocalDevelopmentOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Not allowed by CORS', 403));
    },
    credentials: true,
  })
);

// Request body parsing with 1mb limit
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Public static serving for avatars only (documents require authenticated /api/files/:docId)
app.use('/uploads/avatars', express.static(AVATARS_DIR));

// HTTP request logging (morgan logs method/path/status only, never request bodies or auth tokens)
app.use(morgan(env.isProduction ? 'combined' : 'dev'));

// Global rate limiting and API routes
app.use('/api', globalLimiter, routes);

// 404 handler
app.use((req, res, next) => {
  next(new AppError('Not Found', 404));
});

// Centralized error handling
app.use(errorHandler);

module.exports = app;

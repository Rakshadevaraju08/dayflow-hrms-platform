const rateLimit = require('express-rate-limit');
const AppError = require('../utils/AppError');

const createRateLimitHandler = (message) => (req, res, next) => {
  next(new AppError(message, 429));
};

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler('Too many requests, please try again later.'),
});

const createAuthLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler('Too many authentication attempts, please try again later.'),
  });

const authLimiter = createAuthLimiter();

module.exports = {
  globalLimiter,
  authLimiter,
  createAuthLimiter,
};

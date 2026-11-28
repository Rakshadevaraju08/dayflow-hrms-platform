const env = require('../config/env');
const AppError = require('../utils/AppError');
const { errorResponse } = require('../utils/responseFormatter');

const normalizeValidationErrors = (items) =>
  items.map((item) => ({
    field: item.field || item.path || item.param || undefined,
    message: item.message || item.msg || String(item),
  }));

const mapPrismaError = (err) => {
  if (err.code === 'P2002') {
    const target = err.meta && err.meta.target ? err.meta.target : undefined;
    return {
      statusCode: 409,
      message: 'A record with this unique value already exists',
      errors: target ? { fields: target } : null,
    };
  }

  if (err.code === 'P2025') {
    return {
      statusCode: 404,
      message: (err.meta && err.meta.cause) || 'Record not found',
      errors: null,
    };
  }

  return null;
};

const errorHandler = (err, req, res, _next) => {
  const stack = !env.isProduction && err && err.stack ? err.stack : undefined;

  if (!env.isProduction && err && err.stack) {
    console.error(err.stack);
  } else {
    console.error(err && err.message ? err.message : err);
  }

  // Handle raw express-validator array or ValidationResult
  if (Array.isArray(err)) {
    return errorResponse(
      res,
      'Validation failed',
      normalizeValidationErrors(err),
      400,
      undefined,
      stack
    );
  }

  if (err && typeof err.array === 'function') {
    return errorResponse(
      res,
      'Validation failed',
      normalizeValidationErrors(err.array()),
      400,
      undefined,
      stack
    );
  }

  // Handle Prisma known request errors
  if (err && typeof err.code === 'string' && /^P\d{4}$/.test(err.code)) {
    const mapped = mapPrismaError(err);
    if (mapped) {
      return errorResponse(
        res,
        mapped.message,
        mapped.errors,
        mapped.statusCode,
        undefined,
        stack
      );
    }
  }

  // Handle AppError or standard errors with optional express-validator-style errors array
  let statusCode = err instanceof AppError ? err.statusCode : err.statusCode || 500;
  const message = (err && err.message) || 'Internal Server Error';
  let errors = err && err.errors ? err.errors : null;
  const code = err && typeof err.code === 'string' ? err.code : undefined;

  if (Array.isArray(errors)) {
    errors = normalizeValidationErrors(errors);
    if (!err.statusCode) {
      statusCode = 400;
    }
  }

  return errorResponse(res, message, errors, statusCode, undefined, stack, code);
};

module.exports = errorHandler;

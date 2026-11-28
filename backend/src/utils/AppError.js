/**
 * Custom operational error class carrying an HTTP status code, optional
 * validation/detail errors payload, and optional machine-readable error code.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, errors = null, code = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;

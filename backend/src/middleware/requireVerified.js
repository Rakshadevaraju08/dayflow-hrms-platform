const AppError = require('../utils/AppError');

const requireVerified = (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }

  if (!req.user.isVerified) {
    return next(
      new AppError(
        'Please verify your email address before performing this action.',
        403,
        null,
        'EMAIL_NOT_VERIFIED'
      )
    );
  }

  return next();
};

module.exports = requireVerified;

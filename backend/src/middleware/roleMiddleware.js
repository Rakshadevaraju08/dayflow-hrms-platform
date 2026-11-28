const AppError = require('../utils/AppError');

const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return next(new AppError('Authentication required for role checking.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden. You do not have the required permissions.', 403));
    }

    return next();
  };
};

module.exports = authorizeRoles;

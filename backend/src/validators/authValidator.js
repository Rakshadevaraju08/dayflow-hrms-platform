const { body } = require('express-validator');

const passwordPolicy = (field, label = 'Password') =>
  body(field)
    .isLength({ min: 8 })
    .withMessage(`${label} must be at least 8 characters long`)
    .matches(/[A-Za-z]/)
    .withMessage(`${label} must contain at least one letter`)
    .matches(/\d/)
    .withMessage(`${label} must contain at least one number`);

exports.signupValidator = [
  body('firstName')
    .notEmpty()
    .withMessage('First name is required')
    .trim(),
  body('lastName')
    .notEmpty()
    .withMessage('Last name is required')
    .trim(),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .toLowerCase(),
  passwordPolicy('password', 'Password'),
];

exports.loginValidator = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .toLowerCase(),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

exports.changePasswordValidator = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  passwordPolicy('newPassword', 'New password'),
];

exports.verifyEmailValidator = [
  body('token')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Verification token is required'),
];

exports.forgotPasswordValidator = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .toLowerCase(),
];

exports.resetPasswordValidator = [
  body('token')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Reset token is required'),
  passwordPolicy('password', 'Password'),
];

exports.updateMeValidator = [
  body('firstName')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('First name is required')
    .isLength({ max: 100 })
    .withMessage('First name cannot exceed 100 characters'),
  body('lastName')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Last name must be a string')
    .trim()
    .isLength({ max: 100 })
    .withMessage('Last name cannot exceed 100 characters'),
];

exports.updatePreferencesValidator = [
  body('leaveApprovals')
    .optional()
    .isBoolean()
    .withMessage('leaveApprovals must be a boolean'),
  body('attendanceReminders')
    .optional()
    .isBoolean()
    .withMessage('attendanceReminders must be a boolean'),
  body('payrollUpdates')
    .optional()
    .isBoolean()
    .withMessage('payrollUpdates must be a boolean'),
  body('companyAnnouncements')
    .optional()
    .isBoolean()
    .withMessage('companyAnnouncements must be a boolean'),
];

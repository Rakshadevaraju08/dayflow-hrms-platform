const { body, query } = require('express-validator');

exports.createEmployeeValidator = [
  body('firstName')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('First name is required'),
  body('lastName')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('Last name is required'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .toLowerCase(),
  body('role')
    .optional()
    .isIn(['EMPLOYEE', 'HR'])
    .withMessage('Role must be EMPLOYEE or HR'),
  body('department')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('designation')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('joiningDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('joiningDate must be a valid ISO8601 date'),
  body('employmentType')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('manager')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('location')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('basicSalary')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('basicSalary must be a non-negative number'),
  body('allowances')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('allowances must be a non-negative number'),
  body('deductions')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('deductions must be a non-negative number'),
];

exports.listEmployeesValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
  query('role')
    .optional({ values: 'falsy' })
    .isIn(['EMPLOYEE', 'HR'])
    .withMessage('role must be EMPLOYEE or HR'),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['active', 'inactive'])
    .withMessage('status must be active or inactive'),
  query('sortOrder')
    .optional({ values: 'falsy' })
    .isIn(['asc', 'desc'])
    .withMessage('sortOrder must be asc or desc'),
];

exports.updateEmployeeStatusValidator = [
  body('isActive')
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean'),
];

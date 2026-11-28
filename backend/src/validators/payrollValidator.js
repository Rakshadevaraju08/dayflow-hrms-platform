const { body, param, query } = require('express-validator');

exports.updatePayrollValidator = [
  param('employeeId')
    .isUUID()
    .withMessage('employeeId must be a valid user UUID'),
  body('basicSalary')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('basicSalary must be a non-negative number'),
  body('baseSalary')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('baseSalary must be a non-negative number'),
  body('allowances')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('allowances must be a non-negative number'),
  body('deductions')
    .optional({ values: 'null' })
    .isFloat({ min: 0 })
    .withMessage('deductions must be a non-negative number'),
  body('salaryEffectiveDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('salaryEffectiveDate must be a valid ISO8601 date'),
  body('effectiveDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('effectiveDate must be a valid ISO8601 date'),
];

exports.listPayrollValidator = [
  query('search').optional({ values: 'falsy' }).isString().trim(),
  query('department').optional({ values: 'falsy' }).isString().trim(),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

exports.generatePayrollValidator = [
  body('month')
    .isInt({ min: 1, max: 12 })
    .withMessage('month must be an integer between 1 and 12'),
  body('year')
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
  body('userIds')
    .optional({ values: 'null' })
    .isArray()
    .withMessage('userIds must be an array of user UUIDs'),
  body('userIds.*')
    .optional()
    .isUUID()
    .withMessage('Each entry in userIds must be a valid UUID'),
];

exports.bulkMonthYearValidator = [
  body('month')
    .isInt({ min: 1, max: 12 })
    .withMessage('month must be an integer between 1 and 12'),
  body('year')
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
];

exports.listPayslipsValidator = [
  query('month')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 12 })
    .withMessage('month must be between 1 and 12'),
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
  query('userId')
    .optional({ values: 'falsy' })
    .isUUID()
    .withMessage('userId must be a valid UUID'),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['DRAFT', 'FINALIZED', 'PAID'])
    .withMessage('status must be DRAFT, FINALIZED, or PAID'),
  query('department').optional({ values: 'falsy' }).isString().trim(),
  query('search').optional({ values: 'falsy' }).isString().trim(),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

exports.getMyPayslipsValidator = [
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
];

exports.monthYearQueryValidator = [
  query('month')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 12 })
    .withMessage('month must be between 1 and 12'),
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
];

exports.payslipIdValidator = [
  param('id').isUUID().withMessage('Invalid payslip id'),
];

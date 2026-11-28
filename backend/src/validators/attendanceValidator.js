const { body, param, query } = require('express-validator');

exports.dateFilterValidator = [
  query('month')
    .optional({ values: 'falsy' })
    .matches(/^\d{4}-\d{2}$/)
    .withMessage('month must be formatted as YYYY-MM'),
  query('from')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('from must be a valid ISO8601 date (e.g., YYYY-MM-DD)'),
  query('to')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('to must be a valid ISO8601 date (e.g., YYYY-MM-DD)'),
];

exports.hrFilterValidator = [
  ...exports.dateFilterValidator,
  query('date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('date must be a valid ISO8601 date (e.g., YYYY-MM-DD)'),
  query('employeeId')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .notEmpty()
    .withMessage('employeeId must be a valid string'),
  query('department')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('search')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'])
    .withMessage('Invalid status'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

exports.summaryValidator = [
  query('date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('date must be a valid ISO8601 date (e.g., YYYY-MM-DD)'),
];

exports.manualAttendanceValidator = [
  body('employeeId')
    .isUUID()
    .withMessage('Valid employeeId (User ID) is required'),
  body('date')
    .isISO8601()
    .withMessage('date must be a valid YYYY-MM-DD date'),
  body('status')
    .isIn(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'])
    .withMessage('status must be PRESENT, ABSENT, HALF_DAY, or LEAVE'),
  body('checkIn')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('checkOut')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  body('note')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
];

exports.attendanceIdValidator = [
  param('id')
    .isUUID()
    .withMessage('Invalid attendance record id'),
];

exports.markAbsentJobValidator = [
  body('date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('date must be a valid YYYY-MM-DD date'),
  query('date')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('date must be a valid YYYY-MM-DD date'),
];

const { body, param, query } = require('express-validator');
const { LEAVE_TYPES, LEAVE_STATUSES } = require('../config/leave');

exports.applyLeaveValidator = [
  body('leaveType')
    .isIn(LEAVE_TYPES)
    .withMessage('leaveType must be one of PAID, SICK, UNPAID'),
  body('startDate')
    .notEmpty()
    .withMessage('startDate is required')
    .isISO8601()
    .withMessage('startDate must be a valid date'),
  body('endDate')
    .notEmpty()
    .withMessage('endDate is required')
    .isISO8601()
    .withMessage('endDate must be a valid date'),
  body('remarks')
    .optional({ values: 'null' })
    .isString()
    .withMessage('remarks must be a string')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('remarks cannot exceed 1000 characters'),
  body('reason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('reason must be a string')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('reason cannot exceed 1000 characters'),
];

exports.myLeaveFilterValidator = [
  query('status')
    .optional({ values: 'falsy' })
    .isIn([...LEAVE_STATUSES, 'ALL'])
    .withMessage('status must be PENDING, APPROVED, REJECTED, or CANCELLED'),
  query('leaveType')
    .optional({ values: 'falsy' })
    .isIn([...LEAVE_TYPES, 'ALL'])
    .withMessage('leaveType must be PAID, SICK, or UNPAID'),
  query('type')
    .optional({ values: 'falsy' })
    .isIn([...LEAVE_TYPES, 'ALL'])
    .withMessage('type must be PAID, SICK, or UNPAID'),
  query('from')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('from must be a valid date'),
  query('to')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('to must be a valid date'),
];

exports.hrLeaveFilterValidator = [
  ...exports.myLeaveFilterValidator,
  query('employeeId')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('employee')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('department')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('search')
    .optional({ values: 'falsy' })
    .isString()
    .trim(),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be between 1 and 100'),
];

exports.leaveIdValidator = [
  param('id').isUUID().withMessage('Invalid leave request id'),
];

exports.balanceQueryValidator = [
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
];

exports.userBalanceValidator = [
  param('userId').isUUID().withMessage('Invalid user id'),
  ...exports.balanceQueryValidator,
];

exports.calendarValidator = [
  query('month')
    .optional({ values: 'falsy' })
    .matches(/^\d{4}-\d{2}$/)
    .withMessage('month must be formatted as YYYY-MM'),
];

exports.holidaysValidator = [
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2000, max: 2100 })
    .withMessage('year must be a valid 4-digit year'),
  query('from')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('from must be a valid date'),
  query('to')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('to must be a valid date'),
];

exports.decisionValidator = [
  ...exports.leaveIdValidator,
  body('adminComment')
    .optional({ values: 'null' })
    .isString()
    .withMessage('adminComment must be a string')
    .trim()
    .isLength({ max: 1000 })
    .withMessage('adminComment cannot exceed 1000 characters'),
];

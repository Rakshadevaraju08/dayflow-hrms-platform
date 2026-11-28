const express = require('express');
const { query } = require('express-validator');
const router = express.Router();
const reportController = require('../controllers/reportController');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validate = require('../middleware/validationMiddleware');

const reportQueryValidator = [
  query('from')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('from must be a valid YYYY-MM-DD date'),
  query('to')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('to must be a valid YYYY-MM-DD date'),
  query('department').optional({ values: 'falsy' }).isString().trim(),
  query('format')
    .optional({ values: 'falsy' })
    .isIn(['json', 'csv'])
    .withMessage('format must be json or csv'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 200 })
    .withMessage('limit must be between 1 and 200'),
];

router.get(
  '/attendance',
  authenticate,
  authorizeRoles('HR'),
  reportQueryValidator,
  validate,
  reportController.attendanceReport
);
router.get(
  '/leave',
  authenticate,
  authorizeRoles('HR'),
  reportQueryValidator,
  validate,
  reportController.leaveReport
);
router.get(
  '/payroll',
  authenticate,
  authorizeRoles('HR'),
  reportQueryValidator,
  validate,
  reportController.payrollReport
);

module.exports = router;

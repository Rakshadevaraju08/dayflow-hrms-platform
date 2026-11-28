const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaveController');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const requireVerified = require('../middleware/requireVerified');
const validate = require('../middleware/validationMiddleware');
const {
  applyLeaveValidator,
  myLeaveFilterValidator,
  hrLeaveFilterValidator,
  leaveIdValidator,
  balanceQueryValidator,
  userBalanceValidator,
  calendarValidator,
  holidaysValidator,
  decisionValidator,
} = require('../validators/leaveValidator');

// Employee & shared leave routes
router.post('/', authenticate, requireVerified, applyLeaveValidator, validate, leaveController.applyLeave);
router.get('/me', authenticate, myLeaveFilterValidator, validate, leaveController.getMyLeaves);
router.get('/balance', authenticate, balanceQueryValidator, validate, leaveController.getMyBalance);
router.get('/balance/:userId', authenticate, authorizeRoles('HR'), userBalanceValidator, validate, leaveController.getUserBalance);
router.get('/calendar', authenticate, calendarValidator, validate, leaveController.getCalendar);
router.get('/holidays', authenticate, holidaysValidator, validate, leaveController.getHolidays);

// HR management & summary routes
router.get('/summary', authenticate, authorizeRoles('HR'), hrLeaveFilterValidator, validate, leaveController.getSummary);
router.get('/', authenticate, authorizeRoles('HR'), hrLeaveFilterValidator, validate, leaveController.getLeaves);
router.patch('/:id/approve', authenticate, authorizeRoles('HR'), decisionValidator, validate, leaveController.approveLeave);
router.patch('/:id/reject', authenticate, authorizeRoles('HR'), decisionValidator, validate, leaveController.rejectLeave);

// Owner cancel routes (both POST and PATCH supported)
router.post('/:id/cancel', authenticate, leaveIdValidator, validate, leaveController.cancelLeave);
router.patch('/:id/cancel', authenticate, leaveIdValidator, validate, leaveController.cancelLeave);

module.exports = router;

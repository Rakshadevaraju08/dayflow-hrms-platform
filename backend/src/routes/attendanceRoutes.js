const express = require('express');
const router = express.Router();
const env = require('../config/env');
const attendanceController = require('../controllers/attendanceController');
const {
  dateFilterValidator,
  hrFilterValidator,
  summaryValidator,
  manualAttendanceValidator,
  attendanceIdValidator,
  markAbsentJobValidator,
} = require('../validators/attendanceValidator');
const validate = require('../middleware/validationMiddleware');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const requireVerified = require('../middleware/requireVerified');

const authorizeHrOrCronSecret = (req, res, next) => {
  const cronSecret = req.headers['x-cron-secret'];
  if (env.CRON_SECRET && cronSecret && cronSecret === env.CRON_SECRET) {
    return next();
  }
  return authenticate(req, res, (err) => {
    if (err) return next(err);
    return authorizeRoles('HR')(req, res, next);
  });
};

// Employee self-service routes
router.post('/check-in', authenticate, requireVerified, attendanceController.checkIn);
router.post('/check-out', authenticate, attendanceController.checkOut);
router.get('/today', authenticate, attendanceController.getToday);
router.get('/me', authenticate, dateFilterValidator, validate, attendanceController.getMe);

// HR & scheduled job routes
router.get('/summary', authenticate, authorizeRoles('HR'), summaryValidator, validate, attendanceController.getSummary);
router.get('/export', authenticate, authorizeRoles('HR'), hrFilterValidator, validate, attendanceController.exportCsv);
router.post('/manual', authenticate, authorizeRoles('HR'), manualAttendanceValidator, validate, attendanceController.upsertManual);
router.post('/jobs/mark-absent', authorizeHrOrCronSecret, markAbsentJobValidator, validate, attendanceController.runMarkAbsentJob);
router.get('/', authenticate, authorizeRoles('HR'), hrFilterValidator, validate, attendanceController.getAllAttendance);
router.delete('/:id', authenticate, authorizeRoles('HR'), attendanceIdValidator, validate, attendanceController.deleteAttendance);

module.exports = router;

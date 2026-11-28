const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

router.get('/employee', authenticate, dashboardController.getEmployeeDashboard);
router.get('/admin', authenticate, authorizeRoles('HR'), dashboardController.getAdminDashboard);

module.exports = router;

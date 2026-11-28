const express = require('express');
const router = express.Router();

const healthController = require('../controllers/healthController');
const authRoutes = require('./authRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const leaveRoutes = require('./leaveRoutes');
const payrollRoutes = require('./payrollRoutes');
const employeeRoutes = require('./employeeRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const reportRoutes = require('./reportRoutes');
const notificationRoutes = require('./notificationRoutes');
const fileRoutes = require('./fileRoutes');

router.get('/health', healthController.checkHealth);

router.use('/auth', authRoutes);
router.use('/attendance', attendanceRoutes);

router.use('/leave', leaveRoutes);

router.use('/payroll', payrollRoutes);
router.use('/employees', employeeRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/reports', reportRoutes);
router.use('/notifications', notificationRoutes);
router.use('/files', fileRoutes);

module.exports = router;

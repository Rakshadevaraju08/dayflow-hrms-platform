const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const {
  updatePayrollValidator,
  listPayrollValidator,
  generatePayrollValidator,
  bulkMonthYearValidator,
  listPayslipsValidator,
  getMyPayslipsValidator,
  monthYearQueryValidator,
  payslipIdValidator,
} = require('../validators/payrollValidator');
const validate = require('../middleware/validationMiddleware');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');

// Employee self-service routes
router.get('/me', authenticate, payrollController.getMe);
router.get(
  '/me/payslips',
  authenticate,
  getMyPayslipsValidator,
  validate,
  payrollController.getMyPayslips
);

// HR monthly payroll run & summary routes (declared before /:employeeId)
router.get(
  '/summary',
  authenticate,
  authorizeRoles('HR'),
  monthYearQueryValidator,
  validate,
  payrollController.getSummary
);
router.post(
  '/generate',
  authenticate,
  authorizeRoles('HR'),
  generatePayrollValidator,
  validate,
  payrollController.generatePayroll
);
router.patch(
  '/payslips/bulk/finalize',
  authenticate,
  authorizeRoles('HR'),
  bulkMonthYearValidator,
  validate,
  payrollController.bulkFinalize
);
router.patch(
  '/payslips/bulk/pay',
  authenticate,
  authorizeRoles('HR'),
  bulkMonthYearValidator,
  validate,
  payrollController.bulkPay
);
router.get(
  '/payslips',
  authenticate,
  authorizeRoles('HR'),
  listPayslipsValidator,
  validate,
  payrollController.getPayslips
);

// Individual payslip routes (PDF / status transitions / detail)
router.get(
  '/payslips/:id/pdf',
  authenticate,
  payslipIdValidator,
  validate,
  payrollController.downloadPayslipPdf
);
router.patch(
  '/payslips/:id/finalize',
  authenticate,
  authorizeRoles('HR'),
  payslipIdValidator,
  validate,
  payrollController.finalizePayslip
);
router.patch(
  '/payslips/:id/pay',
  authenticate,
  authorizeRoles('HR'),
  payslipIdValidator,
  validate,
  payrollController.payPayslip
);
router.get(
  '/payslips/:id',
  authenticate,
  payslipIdValidator,
  validate,
  payrollController.getPayslipById
);

// HR salary structure routes
router.get(
  '/',
  authenticate,
  authorizeRoles('HR'),
  listPayrollValidator,
  validate,
  payrollController.getAllPayroll
);
router.put(
  '/:employeeId',
  authenticate,
  authorizeRoles('HR'),
  updatePayrollValidator,
  validate,
  payrollController.updatePayroll
);

module.exports = router;

const express = require('express');
const router = express.Router();

const employeeController = require('../controllers/employeeController');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validate = require('../middleware/validationMiddleware');
const {
  createEmployeeValidator,
  listEmployeesValidator,
  updateEmployeeStatusValidator,
} = require('../validators/employeeValidator');
const { uploadAvatar, uploadDocument } = require('../middleware/upload');

router.get('/me', authenticate, employeeController.getMyProfile);
router.put('/me', authenticate, employeeController.updateMyProfile);
router.post('/me/avatar', authenticate, uploadAvatar, employeeController.uploadMyAvatar);
router.get('/me/documents', authenticate, employeeController.getMyDocuments);
router.post('/me/documents', authenticate, uploadDocument, employeeController.uploadMyDocument);
router.delete('/me/documents/:docId', authenticate, employeeController.deleteMyDocument);
router.get('/directory', authenticate, employeeController.getDirectory);

router.get('/stats', authenticate, authorizeRoles('HR'), employeeController.getStats);
router.get(
  '/',
  authenticate,
  authorizeRoles('HR'),
  listEmployeesValidator,
  validate,
  employeeController.getAllEmployees
);
router.post(
  '/',
  authenticate,
  authorizeRoles('HR'),
  createEmployeeValidator,
  validate,
  employeeController.createEmployee
);
router.get('/:id', authenticate, authorizeRoles('HR'), employeeController.getEmployeeById);
router.put('/:id', authenticate, authorizeRoles('HR'), employeeController.updateEmployee);
router.get('/:id/documents', authenticate, authorizeRoles('HR'), employeeController.getEmployeeDocuments);
router.post(
  '/:id/documents',
  authenticate,
  authorizeRoles('HR'),
  uploadDocument,
  employeeController.uploadEmployeeDocument
);
router.delete(
  '/:id/documents/:docId',
  authenticate,
  authorizeRoles('HR'),
  employeeController.deleteEmployeeDocument
);
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('HR'),
  updateEmployeeStatusValidator,
  validate,
  employeeController.updateEmployeeStatus
);

module.exports = router;

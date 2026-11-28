const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const authenticate = require('../middleware/authMiddleware');
const authorizeRoles = require('../middleware/roleMiddleware');
const validate = require('../middleware/validationMiddleware');

const listValidator = [
  query('unread')
    .optional({ values: 'falsy' })
    .isIn(['true', 'false', '1', '0'])
    .withMessage('unread must be true or false'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be between 1 and 50'),
];

const idValidator = [
  param('id').isUUID().withMessage('Invalid notification id'),
];

const announceValidator = [
  body('title')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('title is required')
    .isLength({ max: 150 })
    .withMessage('title cannot exceed 150 characters'),
  body('body')
    .isString()
    .trim()
    .notEmpty()
    .withMessage('body is required')
    .isLength({ max: 1000 })
    .withMessage('body cannot exceed 1000 characters'),
  body('department').optional({ values: 'falsy' }).isString().trim(),
];

router.get('/', authenticate, listValidator, validate, notificationController.getNotifications);
router.get('/unread-count', authenticate, notificationController.getUnreadCount);
router.patch('/read-all', authenticate, notificationController.markAllAsRead);
router.patch('/:id/read', authenticate, idValidator, validate, notificationController.markAsRead);
router.delete('/:id', authenticate, idValidator, validate, notificationController.deleteNotification);
router.post(
  '/announce',
  authenticate,
  authorizeRoles('HR'),
  announceValidator,
  validate,
  notificationController.sendAnnouncement
);

module.exports = router;

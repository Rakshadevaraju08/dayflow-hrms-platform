const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const {
  signupValidator,
  loginValidator,
  changePasswordValidator,
  verifyEmailValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
  updateMeValidator,
  updatePreferencesValidator,
} = require('../validators/authValidator');
const validate = require('../middleware/validationMiddleware');
const authenticate = require('../middleware/authMiddleware');
const { createAuthLimiter } = require('../middleware/rateLimiters');

const signupLimiter = createAuthLimiter();
const loginLimiter = createAuthLimiter();
const forgotPasswordLimiter = createAuthLimiter();
const resetPasswordLimiter = createAuthLimiter();

router.post('/signup', signupLimiter, signupValidator, validate, authController.register);
router.post('/login', loginLimiter, loginValidator, validate, authController.login);
router.post('/verify-email', verifyEmailValidator, validate, authController.verifyEmail);
router.post('/resend-verification', authenticate, authController.resendVerification);
router.post('/forgot-password', forgotPasswordLimiter, forgotPasswordValidator, validate, authController.forgotPassword);
router.post('/reset-password', resetPasswordLimiter, resetPasswordValidator, validate, authController.resetPassword);
router.get('/me', authenticate, authController.getMe);
router.put('/me', authenticate, updateMeValidator, validate, authController.updateMe);
router.get('/preferences', authenticate, authController.getPreferences);
router.put('/preferences', authenticate, updatePreferencesValidator, validate, authController.updatePreferences);
router.post('/change-password', authenticate, changePasswordValidator, validate, authController.changePassword);

module.exports = router;

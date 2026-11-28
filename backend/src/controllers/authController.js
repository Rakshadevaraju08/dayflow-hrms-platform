const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { successResponse } = require('../utils/responseFormatter');
const { logAudit } = require('../utils/audit');
const mailService = require('../services/mailService');
const { ensureLeaveBalancesForYear } = require('../services/leaveService');
const { getLocalParts } = require('../utils/dateTimezone');
const { notify, mergePreferences, PREFERENCE_KEYS } = require('../utils/notify');

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

const getFrontendOrigin = () =>
  env.FRONTEND_URL.split(',')[0].trim().replace(/\/+$/, '') || 'http://localhost:5173';

const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(rawToken).digest('hex');

const createRawAndHashedToken = () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
  };
};

const formatUser = (user) => ({
  id: user.id,
  firstName: user.firstName,
  lastName: user.lastName,
  name: `${user.firstName} ${user.lastName}`.trim(),
  email: user.email,
  role: user.role,
  isVerified: user.isVerified,
  isActive: user.isActive,
  profilePicture: user.profile?.profilePicture ?? null,
});

const signToken = (user) =>
  jwt.sign({ userId: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });

exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingUser) {
      return next(new AppError('Email is already in use', 409));
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const nameParts = name.trim().split(/\s+/);
    const firstName = nameParts[0];
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

    const { rawToken, tokenHash } = createRawAndHashedToken();
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);

    // Public signup always assigns EMPLOYEE role and creates an EmployeeProfile + verification token
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          firstName,
          lastName,
          email: normalizedEmail,
          passwordHash,
          role: 'EMPLOYEE',
          isVerified: false,
          isActive: true,
          profile: {
            create: {},
          },
          authTokens: {
            create: {
              type: 'EMAIL_VERIFY',
              tokenHash,
              expiresAt,
            },
          },
        },
      });

      await ensureLeaveBalancesForYear(
        createdUser.id,
        getLocalParts(new Date(), env.APP_TIMEZONE).year,
        tx
      );

      await logAudit(
        {
          actorId: createdUser.id,
          action: 'EMPLOYEE_CREATED',
          entity: 'User',
          entityId: createdUser.id,
          meta: { email: createdUser.email, role: createdUser.role, source: 'signup' },
        },
        tx
      );

      return createdUser;
    });

    const verifyUrl = `${getFrontendOrigin()}/verify-email?token=${rawToken}`;
    await mailService.sendVerificationEmail({
      to: user.email,
      name: `${user.firstName} ${user.lastName}`.trim(),
      verifyUrl,
    });

    await notify(user.id, {
      type: 'WELCOME',
      title: 'Welcome to Dayflow',
      body: 'Your Dayflow account has been created. Please verify your email address to get started.',
      link: '/dashboard',
    });

    const token = signToken(user);

    return successResponse(
      res,
      'User registered successfully',
      {
        token,
        user: formatUser(user),
      },
      201
    );
  } catch (error) {
    return next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        profile: { select: { profilePicture: true } },
      },
    });
    if (!user) {
      return next(new AppError('Invalid credentials', 401));
    }

    if (!user.isActive) {
      return next(new AppError('Account deactivated', 403));
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return next(new AppError('Invalid credentials', 401));
    }

    const token = signToken(user);

    return successResponse(res, 'Login successful', {
      token,
      user: formatUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        profile: { select: { profilePicture: true } },
      },
    });

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    return successResponse(res, 'User fetched successfully', formatUser(user));
  } catch (error) {
    return next(error);
  }
};

exports.updateMe = async (req, res, next) => {
  try {
    const firstName = String(req.body.firstName).trim();
    const lastName =
      req.body.lastName !== undefined && req.body.lastName !== null
        ? String(req.body.lastName).trim()
        : undefined;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        firstName,
        ...(lastName !== undefined ? { lastName } : {}),
      },
      include: {
        profile: { select: { profilePicture: true } },
      },
    });

    return successResponse(res, 'Profile updated successfully', formatUser(updated));
  } catch (error) {
    return next(error);
  }
};

exports.getPreferences = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { preferences: true },
    });

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    return successResponse(
      res,
      'Preferences fetched successfully',
      mergePreferences(user.preferences)
    );
  } catch (error) {
    return next(error);
  }
};

exports.updatePreferences = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { preferences: true },
    });

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const current = mergePreferences(user.preferences);
    const nextPrefs = { ...current };
    for (const key of PREFERENCE_KEYS) {
      if (typeof req.body?.[key] === 'boolean') {
        nextPrefs[key] = req.body[key];
      }
    }

    await prisma.user.update({
      where: { id: req.user.id },
      data: { preferences: nextPrefs },
    });

    return successResponse(res, 'Preferences updated successfully', nextPrefs);
  } catch (error) {
    return next(error);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return next(new AppError('Current password is incorrect', 401));
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await notify(user.id, {
      type: 'PASSWORD_CHANGED',
      title: 'Password Changed',
      body: 'Your account password was changed successfully. If this was not you, contact HR immediately.',
      link: '/settings',
    });

    return successResponse(res, 'Password changed successfully', null);
  } catch (error) {
    return next(error);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body;
    const tokenHash = hashToken(token);

    const authToken = await prisma.authToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!authToken || authToken.type !== 'EMAIL_VERIFY') {
      return next(new AppError('Invalid verification token', 400, null, 'INVALID_TOKEN'));
    }

    if (authToken.usedAt) {
      return next(new AppError('Verification token has already been used', 400, null, 'TOKEN_USED'));
    }

    if (authToken.expiresAt < new Date()) {
      return next(new AppError('Verification token has expired', 400, null, 'TOKEN_EXPIRED'));
    }

    const now = new Date();
    const updatedUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: authToken.userId },
        data: { isVerified: true },
      });

      await tx.authToken.updateMany({
        where: {
          userId: authToken.userId,
          type: 'EMAIL_VERIFY',
          usedAt: null,
        },
        data: { usedAt: now },
      });

      return user;
    });

    return successResponse(res, 'Email verified successfully', {
      user: formatUser(updatedUser),
    });
  } catch (error) {
    return next(error);
  }
};

exports.resendVerification = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    if (user.isVerified) {
      return next(new AppError('Email is already verified', 400));
    }

    const latestToken = await prisma.authToken.findFirst({
      where: {
        userId: user.id,
        type: 'EMAIL_VERIFY',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (latestToken) {
      const elapsedMs = Date.now() - latestToken.createdAt.getTime();
      if (elapsedMs < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        return next(
          new AppError(
            `Please wait ${waitSeconds} seconds before requesting another verification email`,
            429
          )
        );
      }
    }

    const { rawToken, tokenHash } = createRawAndHashedToken();
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: user.id,
          type: 'EMAIL_VERIFY',
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });

      await tx.authToken.create({
        data: {
          userId: user.id,
          type: 'EMAIL_VERIFY',
          tokenHash,
          expiresAt,
        },
      });
    });

    const verifyUrl = `${getFrontendOrigin()}/verify-email?token=${rawToken}`;
    await mailService.sendVerificationEmail({
      to: user.email,
      name: `${user.firstName} ${user.lastName}`.trim(),
      verifyUrl,
    });

    return successResponse(res, 'Verification email sent successfully', null);
  } catch (error) {
    return next(error);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const normalizedEmail = String(req.body.email).trim().toLowerCase();
    const genericMessage =
      'If an account with that email exists, password reset instructions have been sent.';

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (user && user.isActive) {
      const { rawToken, tokenHash } = createRawAndHashedToken();
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

      await prisma.authToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash,
          expiresAt,
        },
      });

      const resetUrl = `${getFrontendOrigin()}/reset-password?token=${rawToken}`;
      await mailService.sendPasswordResetEmail({
        to: user.email,
        name: `${user.firstName} ${user.lastName}`.trim(),
        resetUrl,
      });
    }

    return successResponse(res, genericMessage, null);
  } catch (error) {
    return next(error);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const tokenHash = hashToken(token);

    const authToken = await prisma.authToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!authToken || authToken.type !== 'PASSWORD_RESET') {
      return next(new AppError('Invalid or expired password reset token', 400, null, 'INVALID_TOKEN'));
    }

    if (authToken.usedAt) {
      return next(new AppError('Password reset token has already been used', 400, null, 'TOKEN_USED'));
    }

    if (authToken.expiresAt < new Date()) {
      return next(new AppError('Password reset token has expired', 400, null, 'TOKEN_EXPIRED'));
    }

    if (!authToken.user) {
      return next(new AppError('User not found', 404));
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: authToken.userId },
        data: { passwordHash },
      });

      await tx.authToken.updateMany({
        where: {
          userId: authToken.userId,
          type: 'PASSWORD_RESET',
          usedAt: null,
        },
        data: { usedAt: now },
      });
    });

    return successResponse(res, 'Password reset successfully', null);
  } catch (error) {
    return next(error);
  }
};

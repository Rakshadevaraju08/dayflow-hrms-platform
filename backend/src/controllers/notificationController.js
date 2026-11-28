const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { successResponse } = require('../utils/responseFormatter');
const { notifyMany } = require('../utils/notify');
const { logAudit } = require('../utils/audit');

const DEFAULT_NOTIFICATION_LIMIT = 10;

exports.getNotifications = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { unread } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_NOTIFICATION_LIMIT)
    );
    const skip = (page - 1) * limit;

    const where = { userId };
    if (unread === 'true' || unread === '1') {
      where.readAt = null;
    } else if (unread === 'false' || unread === '0') {
      where.readAt = { not: null };
    }

    const [total, unreadCount, notifications] = await Promise.all([
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return successResponse(
      res,
      'Notifications fetched successfully',
      notifications,
      200,
      {
        total,
        unreadCount,
        page,
        limit,
        totalPages,
      }
    );
  } catch (error) {
    return next(error);
  }
};

exports.getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await prisma.notification.count({
      where: {
        userId: req.user.id,
        readAt: null,
      },
    });
    return successResponse(res, 'Unread notification count fetched successfully', {
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

exports.markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findUnique({ where: { id } });

    if (!existing) {
      return next(new AppError('Notification not found', 404));
    }

    if (existing.userId !== req.user.id) {
      return next(new AppError('You can only update your own notifications', 403));
    }

    const updated = existing.readAt
      ? existing
      : await prisma.notification.update({
          where: { id },
          data: { readAt: new Date() },
        });

    return successResponse(res, 'Notification marked as read', updated);
  } catch (error) {
    return next(error);
  }
};

exports.markAllAsRead = async (req, res, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: {
        userId: req.user.id,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    return successResponse(res, 'All notifications marked as read', {
      updatedCount: result.count,
    });
  } catch (error) {
    return next(error);
  }
};

exports.deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.notification.findUnique({ where: { id } });

    if (!existing) {
      return next(new AppError('Notification not found', 404));
    }

    if (existing.userId !== req.user.id) {
      return next(new AppError('You can only delete your own notifications', 403));
    }

    await prisma.notification.delete({ where: { id } });

    return successResponse(res, 'Notification deleted successfully', { id });
  } catch (error) {
    return next(error);
  }
};

exports.sendAnnouncement = async (req, res, next) => {
  try {
    const title = String(req.body.title).trim();
    const body = String(req.body.body).trim();
    const department =
      req.body.department && String(req.body.department).trim()
        ? String(req.body.department).trim()
        : null;

    const recipients = await prisma.user.findMany({
      where: {
        isActive: true,
        ...(department
          ? {
              profile: {
                is: {
                  department: { equals: department, mode: 'insensitive' },
                },
              },
            }
          : {}),
      },
      select: { id: true },
    });

    const userIds = recipients.map((u) => u.id);
    const { notifiedCount } = await notifyMany(userIds, {
      type: 'COMPANY_ANNOUNCEMENT',
      title,
      body,
      link: '/notifications',
    });

    await logAudit({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_SENT',
      entity: 'Notification',
      entityId: department || 'ALL',
      meta: {
        title,
        department: department || 'ALL',
        recipientCount: userIds.length,
        notifiedCount,
      },
    });

    return successResponse(
      res,
      'Announcement sent successfully',
      {
        recipientCount: userIds.length,
        notifiedCount,
      },
      201
    );
  } catch (error) {
    return next(error);
  }
};

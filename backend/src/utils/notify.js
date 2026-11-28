const prisma = require('../config/prisma');

const DEFAULT_PREFERENCES = {
  leaveApprovals: true,
  attendanceReminders: true,
  payrollUpdates: true,
  companyAnnouncements: true,
};

const PREFERENCE_KEYS = Object.keys(DEFAULT_PREFERENCES);

const mergePreferences = (rawPrefs) => {
  const src = rawPrefs && typeof rawPrefs === 'object' && !Array.isArray(rawPrefs) ? rawPrefs : {};
  const merged = {};
  for (const key of PREFERENCE_KEYS) {
    merged[key] = typeof src[key] === 'boolean' ? src[key] : DEFAULT_PREFERENCES[key];
  }
  return merged;
};

const getPreferenceKeyForType = (type = '') => {
  const upper = String(type).toUpperCase();
  if (upper.startsWith('LEAVE_')) return 'leaveApprovals';
  if (upper.startsWith('ATTENDANCE_')) return 'attendanceReminders';
  if (upper.startsWith('PAYSLIP_') || upper.startsWith('PAYROLL_')) return 'payrollUpdates';
  if (upper === 'COMPANY_ANNOUNCEMENT' || upper === 'ANNOUNCEMENT') {
    return 'companyAnnouncements';
  }
  return null;
};

/**
 * Persist a notification for a single user if their preferences allow it.
 * Never throws into callers.
 */
const notify = async (userId, { type, title, body, link = null }) => {
  try {
    if (!userId || !type || !title || !body) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true, preferences: true },
    });
    if (!user || !user.isActive) return null;

    const prefKey = getPreferenceKeyForType(type);
    if (prefKey) {
      const prefs = mergePreferences(user.preferences);
      if (prefs[prefKey] === false) {
        return null;
      }
    }

    return await prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        link,
      },
    });
  } catch (error) {
    console.error('[notify] Failed to create notification:', error.message);
    return null;
  }
};

/**
 * Send a notification to multiple users while respecting per-user preferences.
 * Never throws into callers.
 */
const notifyMany = async (userIds, { type, title, body, link = null }) => {
  try {
    const uniqueIds = Array.from(new Set((userIds || []).filter(Boolean)));
    if (uniqueIds.length === 0 || !type || !title || !body) {
      return { notifiedCount: 0 };
    }

    const prefKey = getPreferenceKeyForType(type);
    const users = await prisma.user.findMany({
      where: {
        id: { in: uniqueIds },
        isActive: true,
      },
      select: { id: true, preferences: true },
    });

    const rows = users
      .filter((u) => {
        if (!prefKey) return true;
        const prefs = mergePreferences(u.preferences);
        return prefs[prefKey] !== false;
      })
      .map((u) => ({
        userId: u.id,
        type,
        title,
        body,
        link,
      }));

    if (rows.length === 0) {
      return { notifiedCount: 0 };
    }

    const result = await prisma.notification.createMany({ data: rows });
    return { notifiedCount: result.count };
  } catch (error) {
    console.error('[notify] Failed to create batch notifications:', error.message);
    return { notifiedCount: 0 };
  }
};

module.exports = {
  DEFAULT_PREFERENCES,
  PREFERENCE_KEYS,
  mergePreferences,
  getPreferenceKeyForType,
  notify,
  notifyMany,
};

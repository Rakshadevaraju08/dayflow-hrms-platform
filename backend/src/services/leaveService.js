const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { logAudit } = require('../utils/audit');
const { notify, notifyMany } = require('../utils/notify');
const {
  LEAVE_ALLOCATIONS,
  BALANCE_LEAVE_TYPES,
  LEAVE_TYPES,
  MAX_PAST_START_DAYS,
  DEFAULT_LEAVE_LIMIT,
} = require('../config/leave');
const {
  getLocalParts,
  toLocalDateOnly,
  parseDateOnlyString,
  formatDateOnly,
  endOfDateOnly,
  isWeekendDateOnly,
  getMonthBounds,
} = require('../utils/dateTimezone');

const isValidUuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const addDaysUtc = (dateOnly, days) =>
  new Date(
    Date.UTC(
      dateOnly.getUTCFullYear(),
      dateOnly.getUTCMonth(),
      dateOnly.getUTCDate() + days
    )
  );

/**
 * Parse a date string or Date into a UTC midnight representing the local calendar date.
 */
const parseLeaveDateOnly = (value) => {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const iso = value.toISOString();
    if (iso.endsWith('T00:00:00.000Z')) {
      return parseDateOnlyString(iso.slice(0, 10));
    }
    return toLocalDateOnly(value, env.APP_TIMEZONE);
  }

  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return parseDateOnlyString(str);
  }
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/i.test(str)) {
    return parseDateOnlyString(str.slice(0, 10));
  }

  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return toLocalDateOnly(parsed, env.APP_TIMEZONE);
};

const userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  isActive: true,
  profile: {
    select: {
      employeeId: true,
      department: true,
      designation: true,
    },
  },
};

const deciderSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
};

const leaveInclude = {
  user: { select: userSelect },
  decidedBy: { select: deciderSelect },
};

/**
 * Compute working days (excluding weekends & Holiday rows) within [startDateOnly, endDateOnly].
 */
const getWorkingDaysInRange = async (startDateOnly, endDateOnly, db = prisma) => {
  const holidays = await db.holiday.findMany({
    where: {
      date: {
        gte: startDateOnly,
        lte: endDateOnly,
      },
    },
    select: { date: true },
  });

  const holidaySet = new Set(holidays.map((h) => formatDateOnly(h.date)));
  const workingDates = [];
  const daysByYear = new Map();

  let cursor = new Date(startDateOnly);
  while (cursor <= endDateOnly) {
    const dateKey = formatDateOnly(cursor);
    if (!isWeekendDateOnly(cursor) && !holidaySet.has(dateKey)) {
      const workDate = new Date(cursor);
      workingDates.push(workDate);
      const yr = workDate.getUTCFullYear();
      daysByYear.set(yr, (daysByYear.get(yr) || 0) + 1);
    }
    cursor = addDaysUtc(cursor, 1);
  }

  return {
    workingDates,
    days: workingDates.length,
    daysByYear,
  };
};

/**
 * Idempotently ensure PAID (18) and SICK (12) LeaveBalance rows exist for a user & year.
 */
const ensureLeaveBalancesForYear = async (userId, year, db = prisma) => {
  await db.leaveBalance.createMany({
    data: BALANCE_LEAVE_TYPES.map((type) => ({
      userId,
      year,
      type,
      allocated: LEAVE_ALLOCATIONS[type],
      used: 0,
    })),
    skipDuplicates: true,
  });
};

const formatBalancePayload = (userId, year, rows = []) => {
  const byType = new Map(rows.map((r) => [r.type, r]));

  const buildEntry = (type) => {
    const row = byType.get(type);
    const allocated = row ? Number(row.allocated) : LEAVE_ALLOCATIONS[type];
    const used = row ? Number(row.used) : 0;
    const remaining = Math.max(0, Number((allocated - used).toFixed(2)));
    return { type, allocated, used, remaining };
  };

  const PAID = buildEntry('PAID');
  const SICK = buildEntry('SICK');

  return {
    userId,
    year,
    PAID,
    SICK,
    balances: [PAID, SICK],
  };
};

const normalizeLeave = (leave, employeeBalance = undefined) => ({
  id: leave.id,
  userId: leave.userId,
  employee: leave.user,
  leaveType: leave.type,
  startDate: leave.startDate,
  endDate: leave.endDate,
  days: leave.days ?? null,
  remarks: leave.reason ?? null,
  status: leave.status,
  adminComment: leave.remarks ?? null,
  decidedById: leave.decidedById ?? null,
  decidedBy: leave.decidedBy ?? null,
  decidedAt: leave.decidedAt ?? null,
  cancelledAt: leave.cancelledAt ?? null,
  createdAt: leave.createdAt,
  updatedAt: leave.updatedAt,
  ...(employeeBalance !== undefined ? { employeeBalance } : {}),
});

const getBalancesForUserYearPairs = async (pairs) => {
  if (!pairs.length) return new Map();

  // Deduplicate userId + year pairs
  const uniqueMap = new Map();
  for (const { userId, year } of pairs) {
    uniqueMap.set(`${userId}:${year}`, { userId, year });
  }
  const uniquePairs = Array.from(uniqueMap.values());

  const existingRows = await prisma.leaveBalance.findMany({
    where: {
      OR: uniquePairs.map(({ userId, year }) => ({ userId, year })),
    },
  });

  // Backfill any missing user/year rows lazily
  const presentKeys = new Set(existingRows.map((r) => `${r.userId}:${r.year}:${r.type}`));
  const missingCreates = [];
  for (const { userId, year } of uniquePairs) {
    for (const type of BALANCE_LEAVE_TYPES) {
      if (!presentKeys.has(`${userId}:${year}:${type}`)) {
        missingCreates.push({
          userId,
          year,
          type,
          allocated: LEAVE_ALLOCATIONS[type],
          used: 0,
        });
      }
    }
  }

  let allRows = existingRows;
  if (missingCreates.length > 0) {
    await prisma.leaveBalance.createMany({ data: missingCreates, skipDuplicates: true });
    allRows = await prisma.leaveBalance.findMany({
      where: {
        OR: uniquePairs.map(({ userId, year }) => ({ userId, year })),
      },
    });
  }

  const grouped = new Map();
  for (const row of allRows) {
    const k = `${row.userId}:${row.year}`;
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k).push(row);
  }

  const result = new Map();
  for (const { userId, year } of uniquePairs) {
    const k = `${userId}:${year}`;
    result.set(k, formatBalancePayload(userId, year, grouped.get(k) || []));
  }
  return result;
};

exports.ensureLeaveBalancesForYear = ensureLeaveBalancesForYear;
exports.getWorkingDaysInRange = getWorkingDaysInRange;
exports.parseLeaveDateOnly = parseLeaveDateOnly;

exports.getBalance = async (userId, yearInput = null) => {
  const currentYear = getLocalParts(new Date(), env.APP_TIMEZONE).year;
  const year = yearInput ? Number.parseInt(yearInput, 10) : currentYear;

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new AppError('year must be a valid 4-digit year', 400);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    throw new AppError('Employee user not found', 404);
  }

  await ensureLeaveBalancesForYear(userId, year);
  const rows = await prisma.leaveBalance.findMany({
    where: { userId, year },
  });

  return formatBalancePayload(userId, year, rows);
};

exports.applyLeave = async (userId, body = {}) => {
  const leaveType = body.leaveType;
  const startDate = parseLeaveDateOnly(body.startDate);
  const endDate = parseLeaveDateOnly(body.endDate);
  const rawRemarks = body.remarks !== undefined ? body.remarks : body.reason;
  const remarks =
    typeof rawRemarks === 'string' && rawRemarks.trim() ? rawRemarks.trim() : null;

  if (!LEAVE_TYPES.includes(leaveType)) {
    throw new AppError('leaveType must be one of PAID, SICK, UNPAID', 400);
  }
  if (!startDate || !endDate) {
    throw new AppError('startDate and endDate must be valid dates', 400);
  }
  if (endDate < startDate) {
    throw new AppError('endDate cannot be before startDate', 400);
  }

  const todayLocal = toLocalDateOnly(new Date(), env.APP_TIMEZONE);
  const minAllowedStart = addDaysUtc(todayLocal, -MAX_PAST_START_DAYS);
  if (startDate < minAllowedStart) {
    throw new AppError(
      `Leave start date cannot be more than ${MAX_PAST_START_DAYS} days in the past`,
      400
    );
  }

  const { days, daysByYear } = await getWorkingDaysInRange(startDate, endDate);
  if (days === 0) {
    throw new AppError(
      'Selected date range contains 0 working days (weekends and holidays are excluded)',
      400
    );
  }

  const overlappingLeave = await prisma.leaveRequest.findFirst({
    where: {
      userId,
      status: { in: ['PENDING', 'APPROVED'] },
      startDate: { lte: endOfDateOnly(endDate) },
      endDate: { gte: startDate },
    },
    select: { id: true },
  });

  if (overlappingLeave) {
    throw new AppError(
      'Leave request overlaps with an existing pending or approved leave',
      409
    );
  }

  if (BALANCE_LEAVE_TYPES.includes(leaveType)) {
    for (const [year, requiredDays] of daysByYear.entries()) {
      await ensureLeaveBalancesForYear(userId, year);
      const balance = await prisma.leaveBalance.findUnique({
        where: {
          userId_year_type: {
            userId,
            year,
            type: leaveType,
          },
        },
      });
      const allocated = balance ? Number(balance.allocated) : LEAVE_ALLOCATIONS[leaveType];
      const used = balance ? Number(balance.used) : 0;
      const remaining = Math.max(0, Number((allocated - used).toFixed(2)));

      if (requiredDays > remaining) {
        throw new AppError(
          `Insufficient ${leaveType} leave balance for ${year}. Remaining balance: ${remaining} day(s), requested: ${requiredDays} day(s).`,
          400
        );
      }
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const leave = await tx.leaveRequest.create({
      data: {
        userId,
        type: leaveType,
        startDate,
        endDate,
        days,
        reason: remarks,
        status: 'PENDING',
      },
      include: leaveInclude,
    });

    await logAudit(
      {
        actorId: userId,
        action: 'LEAVE_APPLIED',
        entity: 'LeaveRequest',
        entityId: leave.id,
        meta: {
          leaveType,
          startDate: formatDateOnly(startDate),
          endDate: formatDateOnly(endDate),
          days,
        },
      },
      tx
    );

    return leave;
  });

  const hrUsers = await prisma.user.findMany({
    where: {
      role: 'HR',
      isActive: true,
      id: { not: userId },
    },
    select: { id: true },
  });
  if (hrUsers.length > 0) {
    const applicantName = `${created.user.firstName} ${created.user.lastName}`.trim();
    await notifyMany(
      hrUsers.map((h) => h.id),
      {
        type: 'LEAVE_REQUEST',
        title: 'New Leave Request',
        body: `${applicantName} requested ${days} day(s) of ${leaveType.toLowerCase()} leave (${formatDateOnly(startDate)} to ${formatDateOnly(endDate)}).`,
        link: '/leave-requests',
      }
    );
  }

  return normalizeLeave(created);
};

const buildLeaveWhere = (query = {}, { allowEmployeeFilters = false } = {}) => {
  const where = {};
  const andConditions = [];

  if (query.status && String(query.status).toUpperCase() !== 'ALL') {
    where.status = String(query.status).toUpperCase();
  }

  const leaveType = query.type || query.leaveType;
  if (leaveType && String(leaveType).toUpperCase() !== 'ALL') {
    where.type = String(leaveType).toUpperCase();
  }

  if (allowEmployeeFilters) {
    const empParam = query.employeeId || query.employee;
    if (empParam) {
      const trimmedEmp = String(empParam).trim();
      if (isValidUuid(trimmedEmp)) {
        where.userId = trimmedEmp;
      } else {
        andConditions.push({
          user: {
            OR: [
              { profile: { is: { employeeId: { equals: trimmedEmp, mode: 'insensitive' } } } },
              { firstName: { contains: trimmedEmp, mode: 'insensitive' } },
              { lastName: { contains: trimmedEmp, mode: 'insensitive' } },
              { email: { contains: trimmedEmp, mode: 'insensitive' } },
            ],
          },
        });
      }
    }

    if (query.department) {
      andConditions.push({
        user: {
          profile: {
            is: {
              department: { equals: String(query.department).trim(), mode: 'insensitive' },
            },
          },
        },
      });
    }

    if (query.search && String(query.search).trim()) {
      const tokens = String(query.search).trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        andConditions.push({
          user: {
            OR: [
              { firstName: { contains: token, mode: 'insensitive' } },
              { lastName: { contains: token, mode: 'insensitive' } },
              { email: { contains: token, mode: 'insensitive' } },
              { profile: { is: { employeeId: { contains: token, mode: 'insensitive' } } } },
            ],
          },
        });
      }
    }
  }

  const from = query.from ? parseLeaveDateOnly(query.from) : null;
  const to = query.to ? parseLeaveDateOnly(query.to) : null;

  if (query.from && !from) {
    throw new AppError('from must be a valid date', 400);
  }
  if (query.to && !to) {
    throw new AppError('to must be a valid date', 400);
  }
  if (from && to && to < from) {
    throw new AppError('to cannot be before from', 400);
  }

  if (from) {
    andConditions.push({ endDate: { gte: from } });
  }
  if (to) {
    andConditions.push({ startDate: { lte: endOfDateOnly(to) } });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  return where;
};

exports.getMyLeaves = async (userId, query = {}) => {
  const baseWhere = buildLeaveWhere(query, { allowEmployeeFilters: false });
  const where = { ...baseWhere, userId };

  const leaves = await prisma.leaveRequest.findMany({
    where,
    include: leaveInclude,
    orderBy: { createdAt: 'desc' },
  });

  return leaves.map((l) => normalizeLeave(l));
};

exports.getAllLeaves = async (query = {}) => {
  const where = buildLeaveWhere(query, { allowEmployeeFilters: true });
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_LEAVE_LIMIT)
  );
  const skip = (page - 1) * limit;

  const [total, leaves] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({
      where,
      include: leaveInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  const pairs = leaves.map((l) => ({
    userId: l.userId,
    year: parseLeaveDateOnly(l.startDate).getUTCFullYear(),
  }));
  const balanceMap = await getBalancesForUserYearPairs(pairs);

  const normalized = leaves.map((l) => {
    const yr = parseLeaveDateOnly(l.startDate).getUTCFullYear();
    const bal = balanceMap.get(`${l.userId}:${yr}`);
    return normalizeLeave(l, bal);
  });

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    leaves: normalized,
    meta: {
      total,
      page,
      limit,
      totalPages,
    },
  };
};

exports.getSummary = async (query = {}) => {
  const filterQuery = { ...query };
  delete filterQuery.status;
  const where = buildLeaveWhere(filterQuery, { allowEmployeeFilters: true });

  const today = toLocalDateOnly(new Date(), env.APP_TIMEZONE);

  const [statusGroups, typeGroups, onLeaveTodayRows] = await Promise.all([
    prisma.leaveRequest.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    }),
    prisma.leaveRequest.groupBy({
      by: ['type'],
      where,
      _count: { _all: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        user: { isActive: true },
        startDate: { lte: endOfDateOnly(today) },
        endDate: { gte: today },
      },
      distinct: ['userId'],
      select: { userId: true },
    }),
  ]);

  const countsByStatus = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    CANCELLED: 0,
  };
  let total = 0;
  for (const g of statusGroups) {
    countsByStatus[g.status] = g._count._all;
    total += g._count._all;
  }

  const byType = {
    PAID: 0,
    SICK: 0,
    UNPAID: 0,
  };
  for (const g of typeGroups) {
    byType[g.type] = g._count._all;
  }

  return {
    total,
    pending: countsByStatus.PENDING,
    approved: countsByStatus.APPROVED,
    rejected: countsByStatus.REJECTED,
    cancelled: countsByStatus.CANCELLED,
    onLeaveToday: onLeaveTodayRows.length,
    byType,
  };
};

exports.approveLeave = async (id, actorId, adminComment = null) => {
  const updatedLeave = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "LeaveRequest" WHERE id = ${id} FOR UPDATE`;

    const leave = await tx.leaveRequest.findUnique({
      where: { id },
    });

    if (!leave) {
      throw new AppError('Leave request not found', 404);
    }

    if (leave.status !== 'PENDING') {
      throw new AppError('Only pending leave requests can be approved', 409);
    }

    const startDate = parseLeaveDateOnly(leave.startDate);
    const endDate = parseLeaveDateOnly(leave.endDate);
    const { workingDates, days, daysByYear } = await getWorkingDaysInRange(
      startDate,
      endDate,
      tx
    );

    if (days === 0) {
      throw new AppError(
        'Cannot approve leave request with 0 working days',
        400
      );
    }

    if (BALANCE_LEAVE_TYPES.includes(leave.type)) {
      for (const [year, requiredDays] of daysByYear.entries()) {
        await ensureLeaveBalancesForYear(leave.userId, year, tx);
        const balance = await tx.leaveBalance.findUnique({
          where: {
            userId_year_type: {
              userId: leave.userId,
              year,
              type: leave.type,
            },
          },
        });

        const allocated = balance ? Number(balance.allocated) : LEAVE_ALLOCATIONS[leave.type];
        const used = balance ? Number(balance.used) : 0;
        const remaining = Math.max(0, Number((allocated - used).toFixed(2)));

        if (requiredDays > remaining) {
          throw new AppError(
            `Cannot approve leave: insufficient ${leave.type} leave balance for ${year}. Remaining balance: ${remaining} day(s), required: ${requiredDays} day(s).`,
            400
          );
        }

        await tx.leaveBalance.update({
          where: {
            userId_year_type: {
              userId: leave.userId,
              year,
              type: leave.type,
            },
          },
          data: {
            used: { increment: requiredDays },
          },
        });
      }
    }

    const now = new Date();
    const updated = await tx.leaveRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        remarks: adminComment,
        decidedById: actorId,
        decidedAt: now,
        days,
      },
      include: leaveInclude,
    });

    const leaveNote = `Approved ${leave.type} leave`;
    for (const workDate of workingDates) {
      await tx.attendance.upsert({
        where: {
          employeeId_date: {
            employeeId: leave.userId,
            date: workDate,
          },
        },
        update: {
          status: 'LEAVE',
          checkIn: null,
          checkOut: null,
          workMinutes: null,
          isLate: false,
          source: 'SYSTEM',
          note: leaveNote,
        },
        create: {
          employeeId: leave.userId,
          date: workDate,
          status: 'LEAVE',
          workMinutes: null,
          isLate: false,
          source: 'SYSTEM',
          note: leaveNote,
        },
      });
    }

    await logAudit(
      {
        actorId,
        action: 'LEAVE_APPROVED',
        entity: 'LeaveRequest',
        entityId: id,
        meta: {
          userId: leave.userId,
          leaveType: leave.type,
          days,
          adminComment,
        },
      },
      tx
    );

    return updated;
  });

  await notify(updatedLeave.userId, {
    type: 'LEAVE_APPROVED',
    title: 'Leave Request Approved',
    body: `Your ${updatedLeave.type.toLowerCase()} leave (${formatDateOnly(updatedLeave.startDate)} to ${formatDateOnly(updatedLeave.endDate)}) was approved${adminComment ? `: "${adminComment}"` : '.'}`,
    link: '/leave',
  });

  const yr = parseLeaveDateOnly(updatedLeave.startDate).getUTCFullYear();
  const balanceMap = await getBalancesForUserYearPairs([
    { userId: updatedLeave.userId, year: yr },
  ]);

  return normalizeLeave(updatedLeave, balanceMap.get(`${updatedLeave.userId}:${yr}`));
};

exports.rejectLeave = async (id, actorId, adminComment = null) => {
  const rejectionComment =
    typeof adminComment === 'string' ? adminComment.trim() : '';
  if (!rejectionComment) {
    throw new AppError('A comment is required to reject a leave request', 400);
  }

  const updatedLeave = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "LeaveRequest" WHERE id = ${id} FOR UPDATE`;

    const leave = await tx.leaveRequest.findUnique({
      where: { id },
    });

    if (!leave) {
      throw new AppError('Leave request not found', 404);
    }

    if (leave.status !== 'PENDING') {
      throw new AppError('Only pending leave requests can be rejected', 409);
    }

    const updated = await tx.leaveRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        remarks: rejectionComment,
        decidedById: actorId,
        decidedAt: new Date(),
      },
      include: leaveInclude,
    });

    await logAudit(
      {
        actorId,
        action: 'LEAVE_REJECTED',
        entity: 'LeaveRequest',
        entityId: id,
        meta: {
          userId: leave.userId,
          adminComment: rejectionComment,
        },
      },
      tx
    );

    return updated;
  });

  await notify(updatedLeave.userId, {
    type: 'LEAVE_REJECTED',
    title: 'Leave Request Rejected',
    body: `Your ${updatedLeave.type.toLowerCase()} leave (${formatDateOnly(updatedLeave.startDate)} to ${formatDateOnly(updatedLeave.endDate)}) was rejected: "${rejectionComment}"`,
    link: '/leave',
  });

  const yr = parseLeaveDateOnly(updatedLeave.startDate).getUTCFullYear();
  const balanceMap = await getBalancesForUserYearPairs([
    { userId: updatedLeave.userId, year: yr },
  ]);

  return normalizeLeave(updatedLeave, balanceMap.get(`${updatedLeave.userId}:${yr}`));
};

exports.cancelLeave = async (id, actorId) => {
  const cancelledLeave = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "LeaveRequest" WHERE id = ${id} FOR UPDATE`;

    const leave = await tx.leaveRequest.findUnique({
      where: { id },
    });

    if (!leave) {
      throw new AppError('Leave request not found', 404);
    }

    if (leave.userId !== actorId) {
      throw new AppError('You can only cancel your own leave requests', 403);
    }

    if (leave.status === 'PENDING') {
      const updated = await tx.leaveRequest.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
        },
        include: leaveInclude,
      });

      await logAudit(
        {
          actorId,
          action: 'LEAVE_CANCELLED',
          entity: 'LeaveRequest',
          entityId: id,
          meta: { previousStatus: 'PENDING' },
        },
        tx
      );

      return updated;
    }

    if (leave.status === 'APPROVED') {
      const todayLocal = toLocalDateOnly(new Date(), env.APP_TIMEZONE);
      const startDate = parseLeaveDateOnly(leave.startDate);
      const endDate = parseLeaveDateOnly(leave.endDate);

      if (startDate <= todayLocal) {
        throw new AppError(
          'Only approved leaves with a start date in the future can be cancelled',
          400
        );
      }

      const { workingDates, daysByYear } = await getWorkingDaysInRange(
        startDate,
        endDate,
        tx
      );

      if (BALANCE_LEAVE_TYPES.includes(leave.type)) {
        for (const [year, revertDays] of daysByYear.entries()) {
          const balance = await tx.leaveBalance.findUnique({
            where: {
              userId_year_type: {
                userId: leave.userId,
                year,
                type: leave.type,
              },
            },
          });

          if (balance) {
            const nextUsed = Math.max(0, Number((balance.used - revertDays).toFixed(2)));
            await tx.leaveBalance.update({
              where: { id: balance.id },
              data: { used: nextUsed },
            });
          }
        }
      }

      if (workingDates.length > 0) {
        await tx.attendance.deleteMany({
          where: {
            employeeId: leave.userId,
            date: {
              gte: startDate,
              lte: endDate,
            },
            status: 'LEAVE',
          },
        });
      }

      const updated = await tx.leaveRequest.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
        },
        include: leaveInclude,
      });

      await logAudit(
        {
          actorId,
          action: 'LEAVE_CANCELLED',
          entity: 'LeaveRequest',
          entityId: id,
          meta: {
            previousStatus: 'APPROVED',
            revertedDays: workingDates.length,
          },
        },
        tx
      );

      return updated;
    }

    throw new AppError(
      'Only pending or upcoming approved leave requests can be cancelled',
      409
    );
  });

  await notify(cancelledLeave.userId, {
    type: 'LEAVE_CANCELLED',
    title: 'Leave Request Cancelled',
    body: `Your ${cancelledLeave.type.toLowerCase()} leave (${formatDateOnly(cancelledLeave.startDate)} to ${formatDateOnly(cancelledLeave.endDate)}) has been cancelled.`,
    link: '/leave',
  });

  return normalizeLeave(cancelledLeave);
};

exports.getCalendar = async ({ month, isHr = false } = {}) => {
  const bounds = getMonthBounds(month, env.APP_TIMEZONE);
  if (!bounds) {
    throw new AppError('month must be formatted as YYYY-MM', 400);
  }

  const [holidays, approvedLeaves] = await Promise.all([
    prisma.holiday.findMany({
      where: {
        date: {
          gte: bounds.start,
          lte: bounds.end,
        },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        user: { isActive: true },
        startDate: { lte: endOfDateOnly(bounds.end) },
        endDate: { gte: bounds.start },
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            profile: {
              select: {
                employeeId: true,
                department: true,
              },
            },
          },
        },
      },
      orderBy: [{ startDate: 'asc' }, { user: { firstName: 'asc' } }],
    }),
  ]);

  const holidayMap = new Map(holidays.map((h) => [formatDateOnly(h.date), h.name]));

  const normalizedLeaves = approvedLeaves.map((leave) => ({
    leaveId: leave.id,
    userId: leave.user.id,
    name: `${leave.user.firstName} ${leave.user.lastName}`.trim(),
    employeeId: leave.user.profile?.employeeId || null,
    department: leave.user.profile?.department || null,
    leaveType: leave.type,
    status: leave.status,
    startKey: formatDateOnly(parseLeaveDateOnly(leave.startDate)),
    endKey: formatDateOnly(parseLeaveDateOnly(leave.endDate)),
  }));

  const days = [];
  const byDate = {};

  let cursor = new Date(bounds.start);
  while (cursor <= bounds.end) {
    const dateKey = formatDateOnly(cursor);
    const weekend = isWeekendDateOnly(cursor);
    const holidayName = holidayMap.get(dateKey) || null;

    let entries = [];
    if (!weekend && !holidayName) {
      const matching = normalizedLeaves.filter(
        (item) => item.startKey <= dateKey && item.endKey >= dateKey
      );
      entries = matching.map((item) =>
        isHr
          ? {
              leaveId: item.leaveId,
              userId: item.userId,
              name: item.name,
              employeeId: item.employeeId,
              department: item.department,
              leaveType: item.leaveType,
              status: item.status,
            }
          : {
              // Limited fields for employee team awareness (names only)
              name: item.name,
            }
      );
    }

    byDate[dateKey] = entries;
    days.push({
      date: dateKey,
      dayOfWeek: cursor.getUTCDay(),
      isWeekend: weekend,
      isHoliday: Boolean(holidayName),
      holidayName,
      entries,
    });

    cursor = addDaysUtc(cursor, 1);
  }

  return {
    month: bounds.month,
    holidays: holidays.map((h) => ({
      id: h.id,
      date: formatDateOnly(h.date),
      name: h.name,
    })),
    days,
    byDate,
  };
};

exports.getHolidays = async ({ year, from, to } = {}) => {
  const where = {};

  if (from || to) {
    where.date = {};
    if (from) {
      const parsedFrom = parseLeaveDateOnly(from);
      if (!parsedFrom) throw new AppError('from must be a valid YYYY-MM-DD date', 400);
      where.date.gte = parsedFrom;
    }
    if (to) {
      const parsedTo = parseLeaveDateOnly(to);
      if (!parsedTo) throw new AppError('to must be a valid YYYY-MM-DD date', 400);
      where.date.lte = parsedTo;
    }
  } else {
    const currentYear = getLocalParts(new Date(), env.APP_TIMEZONE).year;
    const targetYear = year ? Number.parseInt(year, 10) : currentYear;
    if (!Number.isInteger(targetYear) || targetYear < 2000 || targetYear > 2100) {
      throw new AppError('year must be a valid 4-digit year', 400);
    }
    where.date = {
      gte: new Date(Date.UTC(targetYear, 0, 1)),
      lte: new Date(Date.UTC(targetYear, 11, 31)),
    };
  }

  const holidays = await prisma.holiday.findMany({
    where,
    orderBy: { date: 'asc' },
  });

  return holidays.map((h) => ({
    id: h.id,
    date: formatDateOnly(h.date),
    name: h.name,
  }));
};

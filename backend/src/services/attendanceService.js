const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { logAudit } = require('../utils/audit');
const { notify } = require('../utils/notify');
const {
  LATE_AFTER,
  FULL_DAY_MINUTES,
  HALF_DAY_MINUTES,
  DEFAULT_ATTENDANCE_LIMIT,
} = require('../config/attendance');
const {
  toLocalDateOnly,
  parseDateOnlyString,
  formatDateOnly,
  endOfDateOnly,
  isWeekendDateOnly,
  isAfterLocalTime,
  localDateTimeToUtc,
  getMonthBounds,
} = require('../utils/dateTimezone');

const formatWorkDuration = (minutes) => {
  if (minutes === null || minutes === undefined) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
};

const formatAttendanceRecord = (record) => {
  if (!record) return null;
  let workMinutes = record.workMinutes;
  if (workMinutes === null && record.checkIn && record.checkOut) {
    workMinutes = Math.max(
      0,
      Math.round((new Date(record.checkOut).getTime() - new Date(record.checkIn).getTime()) / 60000)
    );
  }

  return {
    id: record.id,
    employeeId: record.employeeId,
    date: formatDateOnly(record.date),
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    status: record.status,
    workMinutes: workMinutes ?? null,
    workingHours: formatWorkDuration(workMinutes),
    isLate: Boolean(record.isLate),
    source: record.source,
    note: record.note ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.user ? { user: record.user } : {}),
  };
};

const evaluateCheckoutOutcome = (workMinutes, existingNote = null) => {
  if (workMinutes >= FULL_DAY_MINUTES) {
    return { status: 'PRESENT', note: existingNote };
  }
  if (workMinutes >= HALF_DAY_MINUTES) {
    return { status: 'HALF_DAY', note: existingNote };
  }
  const shortNote = 'Short hours';
  const note = existingNote
    ? existingNote.includes(shortNote)
      ? existingNote
      : `${existingNote}; ${shortNote}`
    : shortNote;
  return { status: 'HALF_DAY', note };
};

const parseFlexibleTimestamp = (dateStr, value) => {
  if (value === undefined || value === null || value === '') return null;
  const str = String(value).trim();
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
    return localDateTimeToUtc(dateStr, str, env.APP_TIMEZONE);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

exports.checkIn = async (userId, now = new Date()) => {
  const today = toLocalDateOnly(now, env.APP_TIMEZONE);

  if (isWeekendDateOnly(today)) {
    throw new AppError('Check-in is not allowed on weekends', 400);
  }

  const holiday = await prisma.holiday.findUnique({
    where: { date: today },
  });
  if (holiday) {
    throw new AppError(`Check-in is not allowed on holiday: ${holiday.name}`, 400);
  }

  const approvedLeave = await prisma.leaveRequest.findFirst({
    where: {
      userId,
      status: 'APPROVED',
      startDate: { lte: endOfDateOnly(today) },
      endDate: { gte: today },
    },
    select: { id: true },
  });
  if (approvedLeave) {
    throw new AppError('Cannot check in while on approved leave', 409);
  }

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_date: {
        employeeId: userId,
        date: today,
      },
    },
  });
  if (existing) {
    throw new AppError('Already checked in today', 409);
  }

  const isLate = isAfterLocalTime(now, LATE_AFTER, env.APP_TIMEZONE);

  const attendance = await prisma.attendance.create({
    data: {
      employeeId: userId,
      date: today,
      checkIn: now,
      status: 'PRESENT',
      isLate,
      source: 'SELF',
    },
  });

  return formatAttendanceRecord(attendance);
};

exports.checkOut = async (userId, now = new Date()) => {
  const today = toLocalDateOnly(now, env.APP_TIMEZONE);

  const existing = await prisma.attendance.findUnique({
    where: {
      employeeId_date: {
        employeeId: userId,
        date: today,
      },
    },
  });

  if (!existing) {
    throw new AppError('Cannot check out without checking in first', 400);
  }

  if (!existing.checkIn) {
    throw new AppError('Cannot check out without a check-in timestamp', 400);
  }

  if (existing.checkOut) {
    throw new AppError('Already checked out today', 409);
  }

  const workMinutes = Math.max(
    0,
    Math.round((now.getTime() - existing.checkIn.getTime()) / 60000)
  );
  const { status, note } = evaluateCheckoutOutcome(workMinutes, existing.note);

  const attendance = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      checkOut: now,
      workMinutes,
      status,
      note,
    },
  });

  return formatAttendanceRecord(attendance);
};

exports.getToday = async (userId, now = new Date()) => {
  const today = toLocalDateOnly(now, env.APP_TIMEZONE);

  const [record, holiday, approvedLeave] = await Promise.all([
    prisma.attendance.findUnique({
      where: {
        employeeId_date: {
          employeeId: userId,
          date: today,
        },
      },
    }),
    prisma.holiday.findUnique({
      where: { date: today },
      select: { id: true, name: true, date: true },
    }),
    prisma.leaveRequest.findFirst({
      where: {
        userId,
        status: 'APPROVED',
        startDate: { lte: endOfDateOnly(today) },
        endDate: { gte: today },
      },
      select: { id: true, type: true },
    }),
  ]);

  return {
    date: formatDateOnly(today),
    serverTime: now.toISOString(),
    timezone: env.APP_TIMEZONE,
    isWeekend: isWeekendDateOnly(today),
    holiday: holiday ? { id: holiday.id, name: holiday.name, date: formatDateOnly(holiday.date) } : null,
    onLeave: Boolean(approvedLeave),
    record: formatAttendanceRecord(record),
  };
};

exports.getMyAttendance = async (userId, { month, from, to } = {}) => {
  let rangeStart;
  let rangeEnd;
  let resolvedMonth = null;

  if (month) {
    const bounds = getMonthBounds(month, env.APP_TIMEZONE);
    if (!bounds) {
      throw new AppError('month must be formatted as YYYY-MM', 400);
    }
    rangeStart = bounds.start;
    rangeEnd = bounds.end;
    resolvedMonth = bounds.month;
  } else if (from || to) {
    rangeStart = from ? parseDateOnlyString(String(from).slice(0, 10)) : null;
    rangeEnd = to ? parseDateOnlyString(String(to).slice(0, 10)) : null;
    if ((from && !rangeStart) || (to && !rangeEnd)) {
      throw new AppError('from and to must be valid YYYY-MM-DD dates', 400);
    }
    if (!rangeStart) {
      rangeStart = new Date(Date.UTC(rangeEnd.getUTCFullYear(), rangeEnd.getUTCMonth(), 1));
    }
    if (!rangeEnd) {
      rangeEnd = new Date(Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth() + 1, 0));
    }
    if (rangeEnd < rangeStart) {
      throw new AppError('to date cannot be before from date', 400);
    }
  } else {
    const bounds = getMonthBounds(null, env.APP_TIMEZONE);
    rangeStart = bounds.start;
    rangeEnd = bounds.end;
    resolvedMonth = bounds.month;
  }

  const [records, holidays, approvedLeaves] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        employeeId: userId,
        date: {
          gte: rangeStart,
          lte: rangeEnd,
        },
      },
      orderBy: { date: 'desc' },
    }),
    prisma.holiday.findMany({
      where: {
        date: {
          gte: rangeStart,
          lte: rangeEnd,
        },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        status: 'APPROVED',
        startDate: { lte: endOfDateOnly(rangeEnd) },
        endDate: { gte: rangeStart },
      },
      select: { startDate: true, endDate: true, type: true },
    }),
  ]);

  const formattedRecords = records.map(formatAttendanceRecord);
  const recordByDate = new Map(formattedRecords.map((r) => [r.date, r]));
  const holidayByDate = new Map(holidays.map((h) => [formatDateOnly(h.date), h.name]));

  const leaveDates = new Set();
  for (const leave of approvedLeaves) {
    const startKey = formatDateOnly(leave.startDate);
    const endKey = formatDateOnly(leave.endDate);
    let cursor = parseDateOnlyString(startKey);
    const limitDate = parseDateOnlyString(endKey);
    while (cursor && limitDate && cursor <= limitDate) {
      const k = formatDateOnly(cursor);
      if (k >= formatDateOnly(rangeStart) && k <= formatDateOnly(rangeEnd)) {
        leaveDates.add(k);
      }
      cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1));
    }
  }

  const calendar = [];
  let cursor = new Date(rangeStart);
  while (cursor <= rangeEnd) {
    const dateKey = formatDateOnly(cursor);
    const weekend = isWeekendDateOnly(cursor);
    const holidayName = holidayByDate.get(dateKey) || null;
    const record = recordByDate.get(dateKey) || null;
    const onApprovedLeave = leaveDates.has(dateKey);

    let dayStatus = null;
    if (record) {
      dayStatus = record.status;
    } else if (holidayName) {
      dayStatus = 'HOLIDAY';
    } else if (weekend) {
      dayStatus = 'WEEKEND';
    } else if (onApprovedLeave) {
      dayStatus = 'LEAVE';
    }

    calendar.push({
      date: dateKey,
      dayOfWeek: cursor.getUTCDay(),
      isWeekend: weekend,
      isHoliday: Boolean(holidayName),
      holidayName,
      status: dayStatus,
      isLate: record ? record.isLate : false,
      workMinutes: record ? record.workMinutes : null,
      record,
    });

    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1));
  }

  let present = 0;
  let halfDay = 0;
  let absent = 0;
  let leave = 0;
  let late = 0;
  let totalWorkMinutes = 0;
  let workedDaysCount = 0;

  for (const rec of formattedRecords) {
    if (rec.status === 'PRESENT') present += 1;
    else if (rec.status === 'HALF_DAY') halfDay += 1;
    else if (rec.status === 'ABSENT') absent += 1;
    else if (rec.status === 'LEAVE') leave += 1;
    if (rec.isLate) late += 1;
    if (typeof rec.workMinutes === 'number' && rec.workMinutes > 0) {
      totalWorkMinutes += rec.workMinutes;
      workedDaysCount += 1;
    }
  }

  const avgWorkMinutes = workedDaysCount > 0 ? Math.round(totalWorkMinutes / workedDaysCount) : 0;

  return {
    records: formattedRecords,
    summary: {
      present,
      halfDay,
      absent,
      leave,
      late,
      totalWorkMinutes,
      avgWorkMinutes,
    },
    calendar,
    range: {
      month: resolvedMonth,
      from: formatDateOnly(rangeStart),
      to: formatDateOnly(rangeEnd),
    },
  };
};

const buildHrAttendanceWhere = ({ date, from, to, employeeId, department, status, search }) => {
  const where = {};
  const andConditions = [];

  if (employeeId) {
    where.employeeId = employeeId;
  }

  if (status) {
    where.status = status;
  }

  if (date) {
    const parsedDate = parseDateOnlyString(String(date).slice(0, 10));
    if (!parsedDate) {
      throw new AppError('date must be formatted as YYYY-MM-DD', 400);
    }
    where.date = parsedDate;
  } else if (from || to) {
    where.date = {};
    if (from) {
      const parsedFrom = parseDateOnlyString(String(from).slice(0, 10));
      if (!parsedFrom) throw new AppError('from must be formatted as YYYY-MM-DD', 400);
      where.date.gte = parsedFrom;
    }
    if (to) {
      const parsedTo = parseDateOnlyString(String(to).slice(0, 10));
      if (!parsedTo) throw new AppError('to must be formatted as YYYY-MM-DD', 400);
      where.date.lte = parsedTo;
    }
  }

  if (department) {
    andConditions.push({
      user: {
        profile: {
          is: {
            department: { equals: String(department), mode: 'insensitive' },
          },
        },
      },
    });
  }

  if (search && String(search).trim()) {
    const tokens = String(search).trim().split(/\s+/).filter(Boolean);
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

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  return where;
};

exports.getAllAttendance = async (query = {}) => {
  const where = buildHrAttendanceWhere(query);
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_ATTENDANCE_LIMIT)
  );
  const skip = (page - 1) * limit;

  const [total, attendances] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profile: {
              select: {
                employeeId: true,
                department: true,
                designation: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    records: attendances.map(formatAttendanceRecord),
    meta: {
      total,
      page,
      limit,
      totalPages,
    },
  };
};

exports.getSummary = async ({ date } = {}) => {
  const targetDate = date
    ? parseDateOnlyString(String(date).slice(0, 10))
    : toLocalDateOnly(new Date(), env.APP_TIMEZONE);

  if (!targetDate) {
    throw new AppError('date must be formatted as YYYY-MM-DD', 400);
  }

  const [activeUsers, dayAttendances, approvedLeaves, holiday] = await Promise.all([
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true },
    }),
    prisma.attendance.findMany({
      where: {
        date: targetDate,
        user: { isActive: true },
      },
      select: {
        employeeId: true,
        status: true,
        isLate: true,
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        user: { isActive: true },
        startDate: { lte: endOfDateOnly(targetDate) },
        endDate: { gte: targetDate },
      },
      select: { userId: true },
    }),
    prisma.holiday.findUnique({
      where: { date: targetDate },
      select: { id: true, name: true },
    }),
  ]);

  const attendanceByEmployee = new Map(dayAttendances.map((a) => [a.employeeId, a]));
  const leaveUserIds = new Set(approvedLeaves.map((l) => l.userId));

  let present = 0;
  let halfDay = 0;
  let absent = 0;
  let leave = 0;
  let late = 0;

  for (const att of dayAttendances) {
    if (att.status === 'PRESENT') present += 1;
    else if (att.status === 'HALF_DAY') halfDay += 1;
    else if (att.status === 'ABSENT') absent += 1;
    else if (att.status === 'LEAVE') leave += 1;
    if (att.isLate) late += 1;
  }

  // Count active users on approved leave who don't yet have an attendance row
  for (const userId of leaveUserIds) {
    if (!attendanceByEmployee.has(userId)) {
      leave += 1;
    }
  }

  const weekend = isWeekendDateOnly(targetDate);
  const isNonWorkingDay = weekend || Boolean(holiday);

  let notCheckedIn = 0;
  if (!isNonWorkingDay) {
    for (const u of activeUsers) {
      if (!attendanceByEmployee.has(u.id) && !leaveUserIds.has(u.id)) {
        notCheckedIn += 1;
      }
    }
  }

  return {
    date: formatDateOnly(targetDate),
    totalActiveEmployees: activeUsers.length,
    isWeekend: weekend,
    holiday: holiday ? holiday.name : null,
    present,
    halfDay,
    absent,
    onLeave: leave,
    late,
    notCheckedIn,
  };
};

exports.upsertManualAttendance = async (
  { employeeId, date, status, checkIn, checkOut, note },
  actorId
) => {
  const user = await prisma.user.findUnique({
    where: { id: employeeId },
    select: { id: true },
  });

  if (!user) {
    throw new AppError('Employee user not found', 404);
  }

  const dateKey = String(date).slice(0, 10);
  const dateOnly = parseDateOnlyString(dateKey);
  if (!dateOnly) {
    throw new AppError('date must be formatted as YYYY-MM-DD', 400);
  }

  const parsedCheckIn = parseFlexibleTimestamp(dateKey, checkIn);
  const parsedCheckOut = parseFlexibleTimestamp(dateKey, checkOut);

  if (checkIn && !parsedCheckIn) {
    throw new AppError('Invalid checkIn timestamp or time', 400);
  }
  if (checkOut && !parsedCheckOut) {
    throw new AppError('Invalid checkOut timestamp or time', 400);
  }
  if (parsedCheckIn && parsedCheckOut && parsedCheckOut < parsedCheckIn) {
    throw new AppError('checkOut cannot be before checkIn', 400);
  }

  const workMinutes =
    parsedCheckIn && parsedCheckOut
      ? Math.max(0, Math.round((parsedCheckOut.getTime() - parsedCheckIn.getTime()) / 60000))
      : null;

  const isLate =
    parsedCheckIn && ['PRESENT', 'HALF_DAY'].includes(status)
      ? isAfterLocalTime(parsedCheckIn, LATE_AFTER, env.APP_TIMEZONE)
      : false;

  const trimmedNote = note ? String(note).trim() : null;

  const record = await prisma.$transaction(async (tx) => {
    const upserted = await tx.attendance.upsert({
      where: {
        employeeId_date: {
          employeeId,
          date: dateOnly,
        },
      },
      update: {
        status,
        checkIn: parsedCheckIn,
        checkOut: parsedCheckOut,
        workMinutes,
        isLate,
        source: 'HR',
        note: trimmedNote,
      },
      create: {
        employeeId,
        date: dateOnly,
        status,
        checkIn: parsedCheckIn,
        checkOut: parsedCheckOut,
        workMinutes,
        isLate,
        source: 'HR',
        note: trimmedNote,
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            profile: {
              select: {
                employeeId: true,
                department: true,
                designation: true,
              },
            },
          },
        },
      },
    });

    await logAudit(
      {
        actorId,
        action: 'ATTENDANCE_MANUAL_UPSERT',
        entity: 'Attendance',
        entityId: upserted.id,
        meta: {
          employeeId,
          date: dateKey,
          status,
          workMinutes,
          isLate,
          note: trimmedNote,
        },
      },
      tx
    );

    return upserted;
  });

  await notify(employeeId, {
    type: 'ATTENDANCE_OVERRIDE',
    title: 'Attendance Updated by HR',
    body: `Your attendance for ${dateKey} was set to ${status}${trimmedNote ? ` (${trimmedNote})` : ''}.`,
    link: '/attendance',
  });

  return formatAttendanceRecord(record);
};

exports.deleteAttendance = async (id, actorId) => {
  const existing = await prisma.attendance.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new AppError('Attendance record not found', 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendance.delete({ where: { id } });

    await logAudit(
      {
        actorId,
        action: 'ATTENDANCE_DELETED',
        entity: 'Attendance',
        entityId: id,
        meta: {
          employeeId: existing.employeeId,
          date: formatDateOnly(existing.date),
          previousStatus: existing.status,
        },
      },
      tx
    );
  });

  return { id };
};

const escapeCsvValue = (value) => {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Neutralize spreadsheet formula prefixes
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

exports.exportAttendanceCsv = async (query = {}) => {
  const where = buildHrAttendanceWhere(query);

  const records = await prisma.attendance.findMany({
    where,
    orderBy: [{ date: 'desc' }, { user: { firstName: 'asc' } }],
    include: {
      user: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
          profile: {
            select: {
              employeeId: true,
              department: true,
            },
          },
        },
      },
    },
  });

  const headers = [
    'Date',
    'Employee ID',
    'Name',
    'Email',
    'Department',
    'Status',
    'Check-in',
    'Check-out',
    'Work Minutes',
    'Work Hours',
    'Late',
    'Source',
    'Note',
  ];

  const rows = records.map((rec) => {
    const formatted = formatAttendanceRecord(rec);
    const fullName = rec.user ? `${rec.user.firstName} ${rec.user.lastName}`.trim() : '';
    return [
      formatted.date,
      rec.user?.profile?.employeeId || '',
      fullName,
      rec.user?.email || '',
      rec.user?.profile?.department || '',
      formatted.status,
      formatted.checkIn ? new Date(formatted.checkIn).toISOString() : '',
      formatted.checkOut ? new Date(formatted.checkOut).toISOString() : '',
      formatted.workMinutes ?? '',
      formatted.workingHours || '',
      formatted.isLate ? 'Yes' : 'No',
      formatted.source || 'SELF',
      formatted.note || '',
    ]
      .map(escapeCsvValue)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
};

exports.markAbsentForDate = async (dateInput = null, actorId = null) => {
  const targetDate = dateInput
    ? parseDateOnlyString(String(dateInput).slice(0, 10))
    : toLocalDateOnly(new Date(), env.APP_TIMEZONE);

  if (!targetDate) {
    throw new AppError('date must be formatted as YYYY-MM-DD', 400);
  }

  const dateKey = formatDateOnly(targetDate);

  if (isWeekendDateOnly(targetDate)) {
    return { date: dateKey, skipped: true, reason: 'weekend', createdCount: 0 };
  }

  const holiday = await prisma.holiday.findUnique({
    where: { date: targetDate },
    select: { id: true, name: true },
  });
  if (holiday) {
    return {
      date: dateKey,
      skipped: true,
      reason: `holiday:${holiday.name}`,
      createdCount: 0,
    };
  }

  const [activeUsers, existingAttendances, approvedLeaves] = await Promise.all([
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true },
    }),
    prisma.attendance.findMany({
      where: { date: targetDate },
      select: { employeeId: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        startDate: { lte: endOfDateOnly(targetDate) },
        endDate: { gte: targetDate },
      },
      select: { userId: true },
    }),
  ]);

  const existingIds = new Set(existingAttendances.map((a) => a.employeeId));
  const leaveIds = new Set(approvedLeaves.map((l) => l.userId));

  const absentRows = activeUsers
    .filter((u) => !existingIds.has(u.id) && !leaveIds.has(u.id))
    .map((u) => ({
      employeeId: u.id,
      date: targetDate,
      status: 'ABSENT',
      source: 'SYSTEM',
      note: 'Auto-marked absent',
    }));

  if (absentRows.length === 0) {
    return { date: dateKey, skipped: false, createdCount: 0 };
  }

  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.attendance.createMany({
      data: absentRows,
      skipDuplicates: true,
    });

    if (created.count > 0) {
      await logAudit(
        {
          actorId,
          action: 'ATTENDANCE_MARK_ABSENT',
          entity: 'Attendance',
          entityId: dateKey,
          meta: { date: dateKey, createdCount: created.count, source: 'SYSTEM' },
        },
        tx
      );
    }

    return created;
  });

  return { date: dateKey, skipped: false, createdCount: result.count };
};

const env = require('../config/env');
const prisma = require('../config/prisma');
const { ensureLeaveBalancesForYear } = require('./leaveService');
const {
  getLocalParts,
  toLocalDateOnly,
  formatDateOnly,
  endOfDateOnly,
  isWeekendDateOnly,
  getMonthBounds,
} = require('../utils/dateTimezone');

const addDaysUtc = (dateOnly, days) =>
  new Date(
    Date.UTC(
      dateOnly.getUTCFullYear(),
      dateOnly.getUTCMonth(),
      dateOnly.getUTCDate() + days
    )
  );

const roundNumber = (val) => Number(Number(val || 0).toFixed(2));

exports.getEmployeeDashboard = async (userId) => {
  const now = new Date();
  const localParts = getLocalParts(now, env.APP_TIMEZONE);
  const today = toLocalDateOnly(now, env.APP_TIMEZONE);
  const monthBounds = getMonthBounds(null, env.APP_TIMEZONE);

  // Mon-Fri of the current week
  const mondayOffset = (today.getUTCDay() + 6) % 7;
  const weekMonday = addDaysUtc(today, -mondayOffset);
  const weekFriday = addDaysUtc(weekMonday, 4);

  await ensureLeaveBalancesForYear(userId, localParts.year);

  const [
    todayAtt,
    todayHoliday,
    todayLeave,
    monthAttGroups,
    monthLateCount,
    monthWorkAgg,
    weeklyAttRows,
    weeklyHolidays,
    weeklyApprovedLeaves,
    leaveBalances,
    pendingLeaveCount,
    nextApprovedLeave,
    lastPayslip,
    profileSalary,
    upcomingHolidays,
    birthdayRows,
    anniversaryRows,
  ] = await Promise.all([
    prisma.attendance.findUnique({
      where: { employeeId_date: { employeeId: userId, date: today } },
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
      select: { id: true, type: true, startDate: true, endDate: true },
    }),
    prisma.attendance.groupBy({
      by: ['status'],
      where: {
        employeeId: userId,
        date: { gte: monthBounds.start, lte: monthBounds.end },
      },
      _count: { _all: true },
    }),
    prisma.attendance.count({
      where: {
        employeeId: userId,
        date: { gte: monthBounds.start, lte: monthBounds.end },
        isLate: true,
      },
    }),
    prisma.attendance.aggregate({
      where: {
        employeeId: userId,
        date: { gte: monthBounds.start, lte: monthBounds.end },
        workMinutes: { not: null },
      },
      _sum: { workMinutes: true },
      _avg: { workMinutes: true },
    }),
    prisma.attendance.findMany({
      where: {
        employeeId: userId,
        date: { gte: weekMonday, lte: weekFriday },
      },
      select: { date: true, status: true },
    }),
    prisma.holiday.findMany({
      where: { date: { gte: weekMonday, lte: weekFriday } },
      select: { date: true, name: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        status: 'APPROVED',
        startDate: { lte: endOfDateOnly(weekFriday) },
        endDate: { gte: weekMonday },
      },
      select: { startDate: true, endDate: true },
    }),
    prisma.leaveBalance.findMany({
      where: { userId, year: localParts.year },
    }),
    prisma.leaveRequest.count({
      where: { userId, status: 'PENDING' },
    }),
    prisma.leaveRequest.findFirst({
      where: {
        userId,
        status: 'APPROVED',
        endDate: { gte: today },
      },
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        type: true,
        startDate: true,
        endDate: true,
        days: true,
      },
    }),
    prisma.payslip.findFirst({
      where: {
        userId,
        status: { in: ['FINALIZED', 'PAID'] },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      select: {
        id: true,
        month: true,
        year: true,
        netSalary: true,
        grossSalary: true,
        status: true,
        paidAt: true,
      },
    }),
    prisma.employeeProfile.findUnique({
      where: { userId },
      select: {
        basicSalary: true,
        allowances: true,
        deductions: true,
        netSalary: true,
      },
    }),
    prisma.holiday.findMany({
      where: { date: { gte: today } },
      orderBy: { date: 'asc' },
      take: 3,
      select: { id: true, date: true, name: true },
    }),
    prisma.$queryRaw`
      SELECT
        TRIM(CONCAT(u."firstName", ' ', u."lastName")) AS name,
        EXTRACT(DAY FROM ep."dateOfBirth")::int AS day
      FROM "EmployeeProfile" ep
      JOIN "User" u ON u.id = ep."userId"
      WHERE u."isActive" = true
        AND ep."dateOfBirth" IS NOT NULL
        AND EXTRACT(MONTH FROM ep."dateOfBirth") = ${localParts.month}
      ORDER BY day ASC, name ASC
    `,
    prisma.$queryRaw`
      SELECT
        TRIM(CONCAT(u."firstName", ' ', u."lastName")) AS name,
        EXTRACT(DAY FROM ep."joiningDate")::int AS day,
        (${localParts.year} - EXTRACT(YEAR FROM ep."joiningDate")::int)::int AS years
      FROM "EmployeeProfile" ep
      JOIN "User" u ON u.id = ep."userId"
      WHERE u."isActive" = true
        AND ep."joiningDate" IS NOT NULL
        AND EXTRACT(MONTH FROM ep."joiningDate") = ${localParts.month}
        AND EXTRACT(YEAR FROM ep."joiningDate") < ${localParts.year}
      ORDER BY day ASC, name ASC
    `,
  ]);

  // Month attendance counts from groupBy
  const statusMap = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0 };
  for (const g of monthAttGroups) {
    statusMap[g.status] = g._count._all;
  }

  // Mon-Fri weekly strip
  const weekAttByDate = new Map(weeklyAttRows.map((a) => [formatDateOnly(a.date), a.status]));
  const weekHolidaySet = new Set(weeklyHolidays.map((h) => formatDateOnly(h.date)));
  const todayStr = formatDateOnly(today);
  const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const weeklyDays = weekLabels.map((label, idx) => {
    const d = addDaysUtc(weekMonday, idx);
    const dateKey = formatDateOnly(d);
    let status = weekAttByDate.get(dateKey) || null;
    if (!status && weekHolidaySet.has(dateKey)) {
      status = 'HOLIDAY';
    } else if (!status) {
      const onApproved = weeklyApprovedLeaves.some(
        (l) =>
          formatDateOnly(l.startDate) <= dateKey &&
          formatDateOnly(l.endDate) >= dateKey
      );
      if (onApproved) status = 'LEAVE';
    }
    return {
      label,
      date: dateKey,
      status,
      isToday: dateKey === todayStr,
    };
  });

  // Format leave balances
  const balByType = new Map(leaveBalances.map((b) => [b.type, b]));
  const formatBal = (type, defaultAllocated) => {
    const row = balByType.get(type);
    const allocated = row ? Number(row.allocated) : defaultAllocated;
    const used = row ? Number(row.used) : 0;
    return {
      type,
      allocated,
      used,
      remaining: Math.max(0, roundNumber(allocated - used)),
    };
  };

  return {
    serverTime: now.toISOString(),
    timezone: env.APP_TIMEZONE,
    today: {
      date: todayStr,
      isWeekend: isWeekendDateOnly(today),
      holiday: todayHoliday
        ? {
            id: todayHoliday.id,
            name: todayHoliday.name,
            date: formatDateOnly(todayHoliday.date),
          }
        : null,
      onLeave: Boolean(todayLeave),
      record: todayAtt
        ? {
            id: todayAtt.id,
            date: formatDateOnly(todayAtt.date),
            status: todayAtt.status,
            checkIn: todayAtt.checkIn,
            checkOut: todayAtt.checkOut,
            workMinutes: todayAtt.workMinutes,
            isLate: todayAtt.isLate,
            source: todayAtt.source,
          }
        : null,
    },
    monthAttendance: {
      month: monthBounds.month,
      present: statusMap.PRESENT,
      halfDay: statusMap.HALF_DAY,
      absent: statusMap.ABSENT,
      leave: statusMap.LEAVE,
      late: monthLateCount,
      totalWorkMinutes: monthWorkAgg._sum.workMinutes || 0,
      avgWorkMinutes: Math.round(monthWorkAgg._avg.workMinutes || 0),
      weeklyDays,
    },
    leaveBalances: {
      year: localParts.year,
      PAID: formatBal('PAID', 18),
      SICK: formatBal('SICK', 12),
    },
    pendingLeaveCount,
    nextApprovedLeave: nextApprovedLeave
      ? {
          id: nextApprovedLeave.id,
          leaveType: nextApprovedLeave.type,
          startDate: nextApprovedLeave.startDate,
          endDate: nextApprovedLeave.endDate,
          days: nextApprovedLeave.days,
        }
      : null,
    lastPayslip,
    salaryStructure: {
      hasSalary:
        profileSalary !== null &&
        profileSalary.basicSalary !== null &&
        profileSalary.basicSalary !== undefined,
      netSalary: profileSalary?.netSalary ?? null,
    },
    upcomingHolidays: upcomingHolidays.map((h) => ({
      id: h.id,
      date: formatDateOnly(h.date),
      name: h.name,
    })),
    unreadNotificationCount: await prisma.notification.count({
      where: { userId, readAt: null },
    }),
    celebrations: {
      month: localParts.month,
      birthdays: birthdayRows.map((r) => ({ name: r.name, day: r.day })),
      anniversaries: anniversaryRows.map((r) => ({
        name: r.name,
        day: r.day,
        years: r.years,
      })),
    },
  };
};

exports.getAdminDashboard = async () => {
  const now = new Date();
  const localParts = getLocalParts(now, env.APP_TIMEZONE);
  const today = toLocalDateOnly(now, env.APP_TIMEZONE);
  const monthBounds = getMonthBounds(null, env.APP_TIMEZONE);

  // Determine the last 7 working days up to today
  const lookbackStart = addDaysUtc(today, -21);
  const recentHolidays = await prisma.holiday.findMany({
    where: {
      date: { gte: lookbackStart, lte: today },
    },
    select: { date: true, name: true },
  });
  const holidayMap = new Map(recentHolidays.map((h) => [formatDateOnly(h.date), h.name]));

  const last7WorkingDates = [];
  let cursor = new Date(today);
  while (last7WorkingDates.length < 7 && cursor >= lookbackStart) {
    const key = formatDateOnly(cursor);
    if (!isWeekendDateOnly(cursor) && !holidayMap.has(key)) {
      last7WorkingDates.push(new Date(cursor));
    }
    cursor = addDaysUtc(cursor, -1);
  }
  last7WorkingDates.reverse();

  const todayKey = formatDateOnly(today);
  const isTodayWeekend = isWeekendDateOnly(today);
  const todayHolidayName = holidayMap.get(todayKey) || null;

  const [
    totalHeadcount,
    activeHeadcount,
    inactiveHeadcount,
    newThisMonth,
    todayAttGroups,
    todayLateCount,
    extraApprovedLeaveTodayRows,
    pendingLeaveCount,
    topPendingLeaves,
    deptGroups,
    trendAttGroups,
    payrollStatusGroups,
    payrollAgg,
    recentAudits,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.user.count({
      where: {
        OR: [
          {
            profile: {
              is: {
                joiningDate: {
                  gte: monthBounds.start,
                  lte: endOfDateOnly(today),
                },
              },
            },
          },
          {
            profile: { is: null },
            createdAt: { gte: monthBounds.start },
          },
        ],
      },
    }),
    prisma.attendance.groupBy({
      by: ['status'],
      where: {
        date: today,
        user: { isActive: true },
      },
      _count: { _all: true },
    }),
    prisma.attendance.count({
      where: {
        date: today,
        user: { isActive: true },
        isLate: true,
      },
    }),
    prisma.$queryRaw`
      SELECT COUNT(DISTINCT lr."userId")::int AS count
      FROM "LeaveRequest" lr
      JOIN "User" u ON u.id = lr."userId"
      WHERE u."isActive" = true
        AND lr.status = 'APPROVED'
        AND lr."startDate" <= ${endOfDateOnly(today)}
        AND lr."endDate" >= ${today}
        AND NOT EXISTS (
          SELECT 1 FROM "Attendance" a
          WHERE a."employeeId" = lr."userId"
            AND a.date = ${today}
        )
    `,
    prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
    prisma.leaveRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 5,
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
              },
            },
          },
        },
      },
    }),
    prisma.employeeProfile.groupBy({
      by: ['department'],
      where: {
        user: { isActive: true },
      },
      _count: { _all: true },
    }),
    prisma.attendance.groupBy({
      by: ['date', 'status'],
      where: {
        date: { in: last7WorkingDates },
        user: { isActive: true },
      },
      _count: { _all: true },
    }),
    prisma.payslip.groupBy({
      by: ['status'],
      where: {
        month: localParts.month,
        year: localParts.year,
      },
      _count: { _all: true },
    }),
    prisma.payslip.aggregate({
      where: {
        month: localParts.month,
        year: localParts.year,
      },
      _sum: {
        grossSalary: true,
        netSalary: true,
        lopDeduction: true,
      },
      _count: { _all: true },
    }),
    prisma.auditLog.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    }),
  ]);

  // Batch fetch balances only for the <= 5 top pending leave requests
  const pendingUserIds = Array.from(new Set(topPendingLeaves.map((l) => l.userId)));
  const pendingBalances =
    pendingUserIds.length > 0
      ? await prisma.leaveBalance.findMany({
          where: {
            userId: { in: pendingUserIds },
            year: localParts.year,
          },
        })
      : [];
  const balMap = new Map(
    pendingBalances.map((b) => [`${b.userId}:${b.type}`, Math.max(0, b.allocated - b.used)])
  );

  // Today's attendance counts
  const todayCounts = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0 };
  for (const row of todayAttGroups) {
    todayCounts[row.status] = row._count._all;
  }
  const extraOnLeave = extraApprovedLeaveTodayRows[0]?.count || 0;
  const totalAttendanceRowsToday =
    todayCounts.PRESENT + todayCounts.HALF_DAY + todayCounts.ABSENT + todayCounts.LEAVE;
  const onLeaveToday = todayCounts.LEAVE + extraOnLeave;
  const notCheckedIn =
    isTodayWeekend || todayHolidayName
      ? 0
      : Math.max(0, activeHeadcount - totalAttendanceRowsToday - extraOnLeave);

  // Department distribution (aggregate active employees without profile rows as Unassigned if any)
  const deptList = deptGroups
    .map((g) => ({
      department: g.department || 'Unassigned',
      count: g._count._all,
    }))
    .sort((a, b) => b.count - a.count);

  const profileCountSum = deptList.reduce((sum, d) => sum + d.count, 0);
  if (activeHeadcount > profileCountSum) {
    const missingProfiles = activeHeadcount - profileCountSum;
    const unassigned = deptList.find((d) => d.department === 'Unassigned');
    if (unassigned) unassigned.count += missingProfiles;
    else deptList.push({ department: 'Unassigned', count: missingProfiles });
  }

  // Last 7 working days trend
  const trendMap = new Map();
  for (const d of last7WorkingDates) {
    const key = formatDateOnly(d);
    trendMap.set(key, {
      date: key,
      label: new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      present: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
    });
  }
  for (const row of trendAttGroups) {
    const key = formatDateOnly(row.date);
    const entry = trendMap.get(key);
    if (!entry) continue;
    if (row.status === 'PRESENT') entry.present += row._count._all;
    else if (row.status === 'HALF_DAY') entry.halfDay += row._count._all;
    else if (row.status === 'ABSENT') entry.absent += row._count._all;
    else if (row.status === 'LEAVE') entry.leave += row._count._all;
  }

  // Current month payroll snapshot
  const payrollCounts = { DRAFT: 0, FINALIZED: 0, PAID: 0 };
  for (const g of payrollStatusGroups) {
    payrollCounts[g.status] = g._count._all;
  }
  const payrollHeadcount = payrollAgg._count._all || 0;
  let payrollStatus = 'NOT_GENERATED';
  if (payrollHeadcount > 0) {
    if (payrollCounts.PAID === payrollHeadcount) payrollStatus = 'PAID';
    else if (payrollCounts.DRAFT === 0 && payrollCounts.FINALIZED > 0) {
      payrollStatus = payrollCounts.PAID > 0 ? 'PARTIAL_PAID' : 'FINALIZED';
    } else if (payrollCounts.DRAFT === payrollHeadcount) {
      payrollStatus = 'DRAFT';
    } else {
      payrollStatus = 'IN_PROGRESS';
    }
  }

  return {
    serverTime: now.toISOString(),
    headcount: {
      total: totalHeadcount,
      active: activeHeadcount,
      inactive: inactiveHeadcount,
      newThisMonth,
    },
    todayAttendance: {
      date: todayKey,
      isWeekend: isTodayWeekend,
      holiday: todayHolidayName,
      present: todayCounts.PRESENT,
      halfDay: todayCounts.HALF_DAY,
      absent: todayCounts.ABSENT,
      onLeave: onLeaveToday,
      late: todayLateCount,
      notCheckedIn,
    },
    pendingLeaves: {
      count: pendingLeaveCount,
      items: topPendingLeaves.map((l) => ({
        id: l.id,
        userId: l.userId,
        employee: l.user,
        leaveType: l.type,
        startDate: l.startDate,
        endDate: l.endDate,
        days: l.days,
        remarks: l.reason,
        status: l.status,
        remainingBalance:
          l.type === 'UNPAID' ? null : balMap.get(`${l.userId}:${l.type}`) ?? null,
      })),
    },
    departmentDistribution: deptList,
    attendanceTrend: Array.from(trendMap.values()),
    payrollSnapshot: {
      month: localParts.month,
      year: localParts.year,
      status: payrollStatus,
      headcount: payrollHeadcount,
      totalGross: roundNumber(payrollAgg._sum.grossSalary),
      totalNet: roundNumber(payrollAgg._sum.netSalary),
      totalLopDeduction: roundNumber(payrollAgg._sum.lopDeduction),
      statusCounts: {
        draft: payrollCounts.DRAFT,
        finalized: payrollCounts.FINALIZED,
        paid: payrollCounts.PAID,
      },
    },
    recentActivity: recentAudits.map((a) => ({
      id: a.id,
      action: a.action,
      entity: a.entity,
      entityId: a.entityId,
      meta: a.meta,
      actorName: a.actor
        ? `${a.actor.firstName} ${a.actor.lastName}`.trim()
        : 'System',
      actorRole: a.actor?.role || null,
      createdAt: a.createdAt,
    })),
  };
};

const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { logAudit } = require('../utils/audit');
const { notify, notifyMany } = require('../utils/notify');
const {
  formatDateOnly,
  parseDateOnlyString,
  endOfDateOnly,
  isWeekendDateOnly,
  getMonthBounds,
  getLocalParts,
} = require('../utils/dateTimezone');

const DEFAULT_PAYROLL_LIMIT = 15;
const DEFAULT_PAYSLIP_LIMIT = 50;

const roundMoney = (val) => Number(Number(val || 0).toFixed(2));
const calculatePayroll = ({ workingDays, paidDays, basicSalary, allowances = 0, deductions = 0 }) => {
  const basic = roundMoney(basicSalary);
  const extras = roundMoney(allowances);
  const withheld = roundMoney(deductions);
  const grossSalary = roundMoney(basic + extras);
  const paid = Math.min(workingDays, Math.max(0, Number(Number(paidDays || 0).toFixed(2))));
  const lopDays = Math.max(0, Number((workingDays - paid).toFixed(2)));
  const lopDeduction = workingDays > 0 ? roundMoney((grossSalary / workingDays) * lopDays) : 0;
  return {
    paidDays: paid,
    lopDays,
    basicSalary: basic,
    allowances: extras,
    deductions: withheld,
    lopDeduction,
    grossSalary,
    netSalary: Math.max(0, roundMoney(grossSalary - withheld - lopDeduction)),
  };
};

const userSummarySelect = {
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

const formatSalaryRow = (user) => {
  const p = user.profile;
  const hasSalary =
    p !== null &&
    p !== undefined &&
    p.basicSalary !== null &&
    p.basicSalary !== undefined;

  const basicSalary = hasSalary ? Number(p.basicSalary) : null;
  const allowances = hasSalary ? Number(p.allowances || 0) : p?.allowances ?? null;
  const deductions = hasSalary ? Number(p.deductions || 0) : p?.deductions ?? null;
  const grossSalary = hasSalary ? roundMoney(basicSalary + allowances) : null;
  const netSalary = hasSalary
    ? p.netSalary !== null && p.netSalary !== undefined
      ? Number(p.netSalary)
      : roundMoney(grossSalary - deductions)
    : null;

  return {
    employeeId: user.id,
    userId: user.id,
    employeeCode: p?.employeeId ?? null,
    name: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    role: user.role,
    department: p?.department ?? null,
    designation: p?.designation ?? null,
    hasSalary,
    basicSalary,
    allowances,
    deductions,
    grossSalary,
    netSalary,
    salaryEffectiveDate: p?.salaryEffectiveDate ?? null,
  };
};

const formatPayslip = (payslip) => ({
  id: payslip.id,
  userId: payslip.userId,
  employee: payslip.user || undefined,
  employeeName: payslip.user
    ? `${payslip.user.firstName} ${payslip.user.lastName}`.trim()
    : undefined,
  employeeCode: payslip.user?.profile?.employeeId ?? null,
  department: payslip.user?.profile?.department ?? null,
  designation: payslip.user?.profile?.designation ?? null,
  month: payslip.month,
  year: payslip.year,
  workingDays: payslip.workingDays,
  paidDays: payslip.paidDays,
  lopDays: payslip.lopDays,
  basicSalary: payslip.basicSalary,
  allowances: payslip.allowances,
  deductions: payslip.deductions,
  lopDeduction: payslip.lopDeduction,
  grossSalary: payslip.grossSalary,
  netSalary: payslip.netSalary,
  status: payslip.status,
  paidAt: payslip.paidAt ?? null,
  generatedById: payslip.generatedById,
  createdAt: payslip.createdAt,
  updatedAt: payslip.updatedAt,
});

const getWorkingDateKeysForMonth = async (month, year, db = prisma) => {
  const monthStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  const bounds = getMonthBounds(monthStr, env.APP_TIMEZONE);
  if (!bounds) {
    throw new AppError('Invalid month or year', 400);
  }

  const holidays = await db.holiday.findMany({
    where: {
      date: {
        gte: bounds.start,
        lte: bounds.end,
      },
    },
    select: { date: true },
  });

  const holidaySet = new Set(holidays.map((h) => formatDateOnly(h.date)));
  const workingDateKeys = [];

  let cursor = new Date(bounds.start);
  while (cursor <= bounds.end) {
    const key = formatDateOnly(cursor);
    if (!isWeekendDateOnly(cursor) && !holidaySet.has(key)) {
      workingDateKeys.push(key);
    }
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1)
    );
  }

  return {
    bounds,
    workingDateKeys,
    workingDays: workingDateKeys.length,
  };
};

/**
 * Compute monthly payslip figures for one or more users from attendance + approved leave rows.
 */
const computeMonthlyPayslipsData = async ({
  month,
  year,
  userIds = null,
  db = prisma,
}) => {
  const { bounds, workingDateKeys, workingDays } = await getWorkingDateKeysForMonth(
    month,
    year,
    db
  );

  const users = await db.user.findMany({
    where: {
      isActive: true,
      ...(Array.isArray(userIds) && userIds.length > 0 ? { id: { in: userIds } } : {}),
    },
    include: {
      profile: true,
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
  });

  if (users.length === 0) {
    return {
      workingDays,
      computed: [],
      skippedNoSalary: [],
    };
  }

  const activeUserIds = users.map((u) => u.id);

  const [attendances, approvedLeaves] = await Promise.all([
    db.attendance.findMany({
      where: {
        employeeId: { in: activeUserIds },
        date: {
          gte: bounds.start,
          lte: bounds.end,
        },
      },
      select: {
        employeeId: true,
        date: true,
        status: true,
        note: true,
      },
    }),
    db.leaveRequest.findMany({
      where: {
        userId: { in: activeUserIds },
        status: 'APPROVED',
        startDate: { lte: endOfDateOnly(bounds.end) },
        endDate: { gte: bounds.start },
      },
      select: {
        userId: true,
        type: true,
        startDate: true,
        endDate: true,
      },
    }),
  ]);

  // Index attendance by employeeId -> dateKey -> row
  const attByUser = new Map();
  for (const att of attendances) {
    if (!attByUser.has(att.employeeId)) attByUser.set(att.employeeId, new Map());
    attByUser.get(att.employeeId).set(formatDateOnly(att.date), att);
  }

  // Index approved leaves by userId -> dateKey -> leaveType
  const leaveByUser = new Map();
  const startKeyBound = formatDateOnly(bounds.start);
  const endKeyBound = formatDateOnly(bounds.end);
  for (const leave of approvedLeaves) {
    if (!leaveByUser.has(leave.userId)) leaveByUser.set(leave.userId, new Map());
    const userMap = leaveByUser.get(leave.userId);

    let cursor = parseDateOnlyString(formatDateOnly(leave.startDate));
    const endDate = parseDateOnlyString(formatDateOnly(leave.endDate));
    while (cursor && endDate && cursor <= endDate) {
      const k = formatDateOnly(cursor);
      if (k >= startKeyBound && k <= endKeyBound) {
        userMap.set(k, leave.type);
      }
      cursor = new Date(
        Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1)
      );
    }
  }

  const computed = [];
  const skippedNoSalary = [];

  for (const user of users) {
    const profile = user.profile;
    if (
      !profile ||
      profile.basicSalary === null ||
      profile.basicSalary === undefined
    ) {
      skippedNoSalary.push({
        userId: user.id,
        name: `${user.firstName} ${user.lastName}`.trim(),
        reason: 'Salary structure not configured',
      });
      continue;
    }

    const basicSalary = roundMoney(profile.basicSalary);
    const allowances = roundMoney(profile.allowances || 0);
    const deductions = roundMoney(profile.deductions || 0);

    const userAttMap = attByUser.get(user.id) || new Map();
    const userLeaveMap = leaveByUser.get(user.id) || new Map();

    let paidDays = 0;
    for (const dateKey of workingDateKeys) {
      const att = userAttMap.get(dateKey);
      const leaveType = userLeaveMap.get(dateKey);

      if (leaveType) {
        if (leaveType === 'PAID' || leaveType === 'SICK') {
          paidDays += 1;
        }
        // UNPAID approved leave grants 0 paid days (counts toward LOP)
      } else if (att) {
        if (att.status === 'PRESENT') {
          paidDays += 1;
        } else if (att.status === 'HALF_DAY') {
          paidDays += 0.5;
        } else if (att.status === 'LEAVE') {
          if (!/unpaid/i.test(att.note || '')) {
            paidDays += 1;
          }
        }
        // ABSENT adds 0 paidDays
      }
    }

    const figures = calculatePayroll({ workingDays, paidDays, basicSalary, allowances, deductions });

    computed.push({
      userId: user.id,
      month,
      year,
      workingDays,
      ...figures,
    });
  }

  return {
    workingDays,
    computed,
    skippedNoSalary,
  };
};

exports.computeMonthlyPayslipsData = computeMonthlyPayslipsData;
exports.calculatePayroll = calculatePayroll;
exports.formatPayslip = formatPayslip;

exports.getMe = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  });

  if (!user) {
    throw new AppError('Employee not found', 404);
  }

  return formatSalaryRow(user);
};

exports.getAllPayroll = async (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PAYROLL_LIMIT)
  );
  const skip = (page - 1) * limit;

  const where = { isActive: true };
  const andConditions = [];

  if (query.department && String(query.department).trim()) {
    andConditions.push({
      profile: {
        is: {
          department: { equals: String(query.department).trim(), mode: 'insensitive' },
        },
      },
    });
  }

  if (query.search && String(query.search).trim()) {
    const tokens = String(query.search).trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      andConditions.push({
        OR: [
          { firstName: { contains: token, mode: 'insensitive' } },
          { lastName: { contains: token, mode: 'insensitive' } },
          { email: { contains: token, mode: 'insensitive' } },
          { profile: { is: { employeeId: { contains: token, mode: 'insensitive' } } } },
        ],
      });
    }
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: { profile: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      skip,
      take: limit,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    payrolls: users.map(formatSalaryRow),
    meta: {
      total,
      page,
      limit,
      totalPages,
    },
  };
};

exports.updatePayroll = async (employeeId, body = {}, actorId) => {
  const userExists = await prisma.user.findUnique({
    where: { id: employeeId },
    select: { id: true },
  });

  if (!userExists) {
    throw new AppError('Employee not found in the system', 404);
  }

  const rawBasic =
    body.basicSalary !== undefined ? body.basicSalary : body.baseSalary;
  const rawAllowances = body.allowances;
  const rawDeductions = body.deductions;
  const rawEffectiveDate =
    body.salaryEffectiveDate !== undefined
      ? body.salaryEffectiveDate
      : body.effectiveDate;

  const existingProfile = await prisma.employeeProfile.findUnique({
    where: { userId: employeeId },
  });

  const newBasic =
    rawBasic !== undefined && rawBasic !== null
      ? Number(rawBasic)
      : existingProfile?.basicSalary || 0;
  const newAllowances =
    rawAllowances !== undefined && rawAllowances !== null
      ? Number(rawAllowances)
      : existingProfile?.allowances || 0;
  const newDeductions =
    rawDeductions !== undefined && rawDeductions !== null
      ? Number(rawDeductions)
      : existingProfile?.deductions || 0;

  const grossSalary = roundMoney(newBasic + newAllowances);
  const netSalary = roundMoney(grossSalary - newDeductions);

  const effectiveDate = rawEffectiveDate
    ? new Date(rawEffectiveDate)
    : existingProfile?.salaryEffectiveDate || new Date();

  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.employeeProfile.upsert({
      where: { userId: employeeId },
      update: {
        basicSalary: newBasic,
        allowances: newAllowances,
        deductions: newDeductions,
        netSalary,
        salaryEffectiveDate: effectiveDate,
      },
      create: {
        userId: employeeId,
        basicSalary: newBasic,
        allowances: newAllowances,
        deductions: newDeductions,
        netSalary,
        salaryEffectiveDate: effectiveDate,
      },
    });

    await logAudit(
      {
        actorId,
        action: 'SALARY_CHANGED',
        entity: 'EmployeeProfile',
        entityId: employeeId,
        meta: {
          basicSalary: newBasic,
          allowances: newAllowances,
          deductions: newDeductions,
          grossSalary,
          netSalary,
          salaryEffectiveDate: effectiveDate,
        },
      },
      tx
    );

    return tx.user.findUnique({
      where: { id: employeeId },
      include: { profile: true },
    });
  });

  return formatSalaryRow(updatedUser);
};

exports.generatePayroll = async ({ month, year, userIds = null }, actorId) => {
  return prisma.$transaction(async (tx) => {
    const { workingDays, computed, skippedNoSalary } = await computeMonthlyPayslipsData({
      month,
      year,
      userIds,
      db: tx,
    });

    if (computed.length === 0) {
      throw new AppError(
        'No eligible active employees with configured salary structure found',
        400
      );
    }

    const targetIds = computed.map((c) => c.userId);
    const existingPayslips = await tx.payslip.findMany({
      where: {
        month,
        year,
        userId: { in: targetIds },
      },
    });

    const immutable = existingPayslips.filter(
      (p) => p.status === 'FINALIZED' || p.status === 'PAID'
    );
    if (immutable.length > 0) {
      throw new AppError(
        `Cannot regenerate payroll: ${immutable.length} payslip(s) for ${year}-${String(
          month
        ).padStart(2, '0')} are already FINALIZED or PAID`,
        409
      );
    }

    const existingMap = new Map(existingPayslips.map((p) => [p.userId, p]));
    let createdCount = 0;
    let updatedCount = 0;
    let totalGross = 0;
    let totalNet = 0;
    let totalLopDeduction = 0;

    const generatedPayslips = [];
    for (const item of computed) {
      if (existingMap.has(item.userId)) updatedCount += 1;
      else createdCount += 1;

      const saved = await tx.payslip.upsert({
        where: {
          userId_month_year: {
            userId: item.userId,
            month,
            year,
          },
        },
        update: {
          workingDays: item.workingDays,
          paidDays: item.paidDays,
          lopDays: item.lopDays,
          basicSalary: item.basicSalary,
          allowances: item.allowances,
          deductions: item.deductions,
          lopDeduction: item.lopDeduction,
          grossSalary: item.grossSalary,
          netSalary: item.netSalary,
          status: 'DRAFT',
          paidAt: null,
          generatedById: actorId,
        },
        create: {
          ...item,
          status: 'DRAFT',
          generatedById: actorId,
        },
        include: {
          user: { select: userSummarySelect },
        },
      });

      totalGross += saved.grossSalary;
      totalNet += saved.netSalary;
      totalLopDeduction += saved.lopDeduction;
      generatedPayslips.push(formatPayslip(saved));
    }

    await logAudit(
      {
        actorId,
        action: 'PAYROLL_GENERATED',
        entity: 'Payslip',
        entityId: `${year}-${String(month).padStart(2, '0')}`,
        meta: {
          month,
          year,
          workingDays,
          createdCount,
          updatedCount,
          skippedNoSalaryCount: skippedNoSalary.length,
          totalGross: roundMoney(totalGross),
          totalNet: roundMoney(totalNet),
        },
      },
      tx
    );

    return {
      month,
      year,
      workingDays,
      generatedCount: generatedPayslips.length,
      createdCount,
      updatedCount,
      skippedNoSalaryCount: skippedNoSalary.length,
      skippedNoSalary,
      totalGross: roundMoney(totalGross),
      totalNet: roundMoney(totalNet),
      totalLopDeduction: roundMoney(totalLopDeduction),
      payslips: generatedPayslips,
    };
  });
};

exports.finalizePayslip = async (id, actorId) => {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Payslip" WHERE id = ${id} FOR UPDATE`;

    const existing = await tx.payslip.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Payslip not found', 404);
    }
    if (existing.status !== 'DRAFT') {
      throw new AppError('Only DRAFT payslips can be finalized', 409);
    }

    const payslip = await tx.payslip.update({
      where: { id },
      data: { status: 'FINALIZED' },
      include: { user: { select: userSummarySelect } },
    });

    await logAudit(
      {
        actorId,
        action: 'PAYSLIP_FINALIZED',
        entity: 'Payslip',
        entityId: id,
        meta: { userId: existing.userId, month: existing.month, year: existing.year },
      },
      tx
    );

    return payslip;
  });

  await notify(updated.userId, {
    type: 'PAYSLIP_FINALIZED',
    title: 'Payslip Finalized',
    body: `Your payslip for ${String(updated.month).padStart(2, '0')}/${updated.year} has been finalized and is ready to view.`,
    link: '/salary',
  });

  return formatPayslip(updated);
};

exports.payPayslip = async (id, actorId) => {
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Payslip" WHERE id = ${id} FOR UPDATE`;

    const existing = await tx.payslip.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Payslip not found', 404);
    }
    if (existing.status === 'PAID') {
      throw new AppError('Payslip is already marked as PAID', 409);
    }
    if (existing.status !== 'FINALIZED') {
      throw new AppError('Payslip must be FINALIZED before marking as PAID', 409);
    }

    const paidAt = new Date();
    const payslip = await tx.payslip.update({
      where: { id },
      data: { status: 'PAID', paidAt },
      include: { user: { select: userSummarySelect } },
    });

    await logAudit(
      {
        actorId,
        action: 'PAYSLIP_PAID',
        entity: 'Payslip',
        entityId: id,
        meta: {
          userId: existing.userId,
          month: existing.month,
          year: existing.year,
          netSalary: existing.netSalary,
          paidAt,
        },
      },
      tx
    );

    return payslip;
  });

  await notify(updated.userId, {
    type: 'PAYSLIP_PAID',
    title: 'Payslip Marked as Paid',
    body: `Your payslip for ${String(updated.month).padStart(2, '0')}/${updated.year} has been marked as paid.`,
    link: '/salary',
  });

  return formatPayslip(updated);
};

exports.bulkFinalize = async ({ month, year }, actorId) => {
  const outcome = await prisma.$transaction(async (tx) => {
    const totalForPeriod = await tx.payslip.count({
      where: { month, year },
    });
    if (totalForPeriod === 0) {
      throw new AppError('No payslips found for the specified month and year', 404);
    }

    const draftPayslips = await tx.payslip.findMany({
      where: { month, year, status: 'DRAFT' },
      select: { userId: true },
    });
    if (draftPayslips.length === 0) {
      throw new AppError('No DRAFT payslips remaining to finalize for this period', 409);
    }

    const result = await tx.payslip.updateMany({
      where: { month, year, status: 'DRAFT' },
      data: { status: 'FINALIZED' },
    });

    await logAudit(
      {
        actorId,
        action: 'PAYROLL_BULK_FINALIZED',
        entity: 'Payslip',
        entityId: `${year}-${String(month).padStart(2, '0')}`,
        meta: { month, year, updatedCount: result.count },
      },
      tx
    );

    return {
      month,
      year,
      updatedCount: result.count,
      userIds: draftPayslips.map((p) => p.userId),
    };
  });

  await notifyMany(outcome.userIds, {
    type: 'PAYSLIP_FINALIZED',
    title: 'Payslip Finalized',
    body: `Your payslip for ${String(month).padStart(2, '0')}/${year} has been finalized and is ready to download.`,
    link: '/salary',
  });

  return { month: outcome.month, year: outcome.year, updatedCount: outcome.updatedCount };
};

exports.bulkPay = async ({ month, year }, actorId) => {
  return prisma.$transaction(async (tx) => {
    const totalForPeriod = await tx.payslip.count({
      where: { month, year },
    });
    if (totalForPeriod === 0) {
      throw new AppError('No payslips found for the specified month and year', 404);
    }

    const finalizedCount = await tx.payslip.count({
      where: { month, year, status: 'FINALIZED' },
    });
    if (finalizedCount === 0) {
      const draftCount = await tx.payslip.count({
        where: { month, year, status: 'DRAFT' },
      });
      if (draftCount > 0) {
        throw new AppError(
          'Finalize DRAFT payslips before marking this period as PAID',
          400
        );
      }
      throw new AppError('All payslips for this period are already PAID', 409);
    }

    const paidAt = new Date();
    const result = await tx.payslip.updateMany({
      where: { month, year, status: 'FINALIZED' },
      data: { status: 'PAID', paidAt },
    });

    await logAudit(
      {
        actorId,
        action: 'PAYROLL_BULK_PAID',
        entity: 'Payslip',
        entityId: `${year}-${String(month).padStart(2, '0')}`,
        meta: { month, year, updatedCount: result.count, paidAt },
      },
      tx
    );

    return { month, year, updatedCount: result.count, paidAt };
  });
};

exports.getPayslips = async (query = {}) => {
  const where = {};
  const andConditions = [];

  if (query.month) where.month = Number.parseInt(query.month, 10);
  if (query.year) where.year = Number.parseInt(query.year, 10);
  if (query.userId) where.userId = query.userId;
  if (query.status) where.status = query.status;

  if (query.department && String(query.department).trim()) {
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

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PAYSLIP_LIMIT)
  );
  const skip = (page - 1) * limit;

  const [total, payslips] = await Promise.all([
    prisma.payslip.count({ where }),
    prisma.payslip.findMany({
      where,
      include: { user: { select: userSummarySelect } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { user: { firstName: 'asc' } }],
      skip,
      take: limit,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    payslips: payslips.map(formatPayslip),
    meta: {
      total,
      page,
      limit,
      totalPages,
    },
  };
};

exports.getMyPayslips = async (userId, { year } = {}) => {
  const where = {
    userId,
    status: { in: ['FINALIZED', 'PAID'] },
  };
  if (year) {
    where.year = Number.parseInt(year, 10);
  }

  const payslips = await prisma.payslip.findMany({
    where,
    include: { user: { select: userSummarySelect } },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  });

  return payslips.map(formatPayslip);
};

exports.getPayslipByIdAuthorized = async (id, actor) => {
  const payslip = await prisma.payslip.findUnique({
    where: { id },
    include: { user: { select: userSummarySelect } },
  });

  if (!payslip) {
    throw new AppError('Payslip not found', 404);
  }

  const isHr = actor.role === 'HR';
  if (!isHr) {
    if (payslip.userId !== actor.id) {
      throw new AppError('Forbidden. You can only access your own payslips.', 403);
    }
    if (payslip.status === 'DRAFT') {
      throw new AppError('Draft payslips are not available until finalized.', 403);
    }
  }

  return formatPayslip(payslip);
};

exports.getSummary = async ({ month, year } = {}) => {
  const localParts = getLocalParts(new Date(), env.APP_TIMEZONE);
  const targetMonth = month ? Number.parseInt(month, 10) : localParts.month;
  const targetYear = year ? Number.parseInt(year, 10) : localParts.year;

  const payslips = await prisma.payslip.findMany({
    where: {
      month: targetMonth,
      year: targetYear,
    },
    select: {
      grossSalary: true,
      netSalary: true,
      deductions: true,
      lopDeduction: true,
      lopDays: true,
      status: true,
    },
  });

  let totalGross = 0;
  let totalNet = 0;
  let totalDeductions = 0;
  let totalLopDeduction = 0;
  let totalLopDays = 0;
  let draft = 0;
  let finalized = 0;
  let paid = 0;

  for (const p of payslips) {
    totalGross += p.grossSalary;
    totalNet += p.netSalary;
    totalDeductions += p.deductions;
    totalLopDeduction += p.lopDeduction;
    totalLopDays += p.lopDays;
    if (p.status === 'DRAFT') draft += 1;
    else if (p.status === 'FINALIZED') finalized += 1;
    else if (p.status === 'PAID') paid += 1;
  }

  return {
    month: targetMonth,
    year: targetYear,
    headcount: payslips.length,
    totalGross: roundMoney(totalGross),
    totalNet: roundMoney(totalNet),
    totalDeductions: roundMoney(totalDeductions),
    totalLop: roundMoney(totalLopDeduction),
    totalLopDeduction: roundMoney(totalLopDeduction),
    totalLopDays: roundMoney(totalLopDays),
    statusCounts: {
      draft,
      finalized,
      paid,
    },
  };
};

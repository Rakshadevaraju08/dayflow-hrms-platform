const env = require('../config/env');
const prisma = require('../config/prisma');
const AppError = require('../utils/AppError');
const { buildCsv } = require('../utils/csv');
const {
  parseDateOnlyString,
  formatDateOnly,
  endOfDateOnly,
  getLocalParts,
} = require('../utils/dateTimezone');

const DEFAULT_PREVIEW_LIMIT = 50;

const parseRangeFilters = ({ from, to, department }) => {
  const fromDate = from ? parseDateOnlyString(String(from).slice(0, 10)) : null;
  const toDate = to ? parseDateOnlyString(String(to).slice(0, 10)) : null;

  if (from && !fromDate) {
    throw new AppError('from must be a valid YYYY-MM-DD date', 400);
  }
  if (to && !toDate) {
    throw new AppError('to must be a valid YYYY-MM-DD date', 400);
  }
  if (fromDate && toDate && toDate < fromDate) {
    throw new AppError('to date cannot be before from date', 400);
  }

  return {
    fromDate,
    toDate,
    department: department && String(department).trim() ? String(department).trim() : null,
  };
};

const formatLocalTime = (date) => {
  if (!date) return '';
  const parts = getLocalParts(new Date(date), env.APP_TIMEZONE);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
};

exports.getAttendanceReport = async (query = {}) => {
  const { fromDate, toDate, department } = parseRangeFilters(query);
  const isCsv = String(query.format || '').toLowerCase() === 'csv';
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PREVIEW_LIMIT)
  );

  const where = {};
  if (fromDate || toDate) {
    where.date = {};
    if (fromDate) where.date.gte = fromDate;
    if (toDate) where.date.lte = toDate;
  }
  if (department) {
    where.user = {
      profile: {
        is: { department: { equals: department, mode: 'insensitive' } },
      },
    };
  }

  const [totalCount, records] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: [{ date: 'desc' }, { user: { firstName: 'asc' } }],
      ...(isCsv ? {} : { take: limit }),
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
    }),
  ]);

  const columns = [
    { key: 'date', label: 'Date' },
    { key: 'employeeId', label: 'Employee ID' },
    { key: 'employeeName', label: 'Employee Name' },
    { key: 'department', label: 'Department' },
    { key: 'status', label: 'Status' },
    { key: 'checkIn', label: 'Check In' },
    { key: 'checkOut', label: 'Check Out' },
    { key: 'workMinutes', label: 'Work Minutes' },
    { key: 'isLate', label: 'Late' },
    { key: 'source', label: 'Source' },
    { key: 'note', label: 'Note' },
  ];

  const rows = records.map((r) => ({
    date: formatDateOnly(r.date),
    employeeId: r.user?.profile?.employeeId || '',
    employeeName: r.user ? `${r.user.firstName} ${r.user.lastName}`.trim() : '',
    department: r.user?.profile?.department || '',
    status: r.status,
    checkIn: formatLocalTime(r.checkIn),
    checkOut: formatLocalTime(r.checkOut),
    workMinutes: r.workMinutes ?? 0,
    isLate: r.isLate ? 'Yes' : 'No',
    source: r.source || 'SELF',
    note: r.note || '',
  }));

  if (isCsv) {
    const csv = buildCsv(
      columns.map((c) => c.label),
      rows.map((row) => columns.map((c) => row[c.key]))
    );
    return {
      isCsv: true,
      csv,
      filename: `dayflow-attendance-report-${formatDateOnly(new Date())}.csv`,
    };
  }

  return {
    isCsv: false,
    reportType: 'attendance',
    columns,
    rows,
    totalCount,
  };
};

exports.getLeaveReport = async (query = {}) => {
  const { fromDate, toDate, department } = parseRangeFilters(query);
  const isCsv = String(query.format || '').toLowerCase() === 'csv';
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PREVIEW_LIMIT)
  );

  const andConditions = [];
  if (fromDate) {
    andConditions.push({ endDate: { gte: fromDate } });
  }
  if (toDate) {
    andConditions.push({ startDate: { lte: endOfDateOnly(toDate) } });
  }
  if (department) {
    andConditions.push({
      user: {
        profile: {
          is: { department: { equals: department, mode: 'insensitive' } },
        },
      },
    });
  }
  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const [totalCount, records] = await Promise.all([
    prisma.leaveRequest.count({ where }),
    prisma.leaveRequest.findMany({
      where,
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      ...(isCsv ? {} : { take: limit }),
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
    }),
  ]);

  const columns = [
    { key: 'employeeId', label: 'Employee ID' },
    { key: 'employeeName', label: 'Employee Name' },
    { key: 'department', label: 'Department' },
    { key: 'leaveType', label: 'Leave Type' },
    { key: 'startDate', label: 'Start Date' },
    { key: 'endDate', label: 'End Date' },
    { key: 'days', label: 'Working Days' },
    { key: 'status', label: 'Status' },
    { key: 'remarks', label: 'Employee Remarks' },
    { key: 'adminComment', label: 'HR Comment' },
  ];

  const rows = records.map((l) => ({
    employeeId: l.user?.profile?.employeeId || '',
    employeeName: l.user ? `${l.user.firstName} ${l.user.lastName}`.trim() : '',
    department: l.user?.profile?.department || '',
    leaveType: l.type,
    startDate: formatDateOnly(l.startDate),
    endDate: formatDateOnly(l.endDate),
    days: l.days ?? 0,
    status: l.status,
    remarks: l.reason || '',
    adminComment: l.remarks || '',
  }));

  if (isCsv) {
    const csv = buildCsv(
      columns.map((c) => c.label),
      rows.map((row) => columns.map((c) => row[c.key]))
    );
    return {
      isCsv: true,
      csv,
      filename: `dayflow-leave-report-${formatDateOnly(new Date())}.csv`,
    };
  }

  return {
    isCsv: false,
    reportType: 'leave',
    columns,
    rows,
    totalCount,
  };
};

exports.getPayrollReport = async (query = {}) => {
  const { fromDate, toDate, department } = parseRangeFilters(query);
  const isCsv = String(query.format || '').toLowerCase() === 'csv';
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(query.limit, 10) || DEFAULT_PREVIEW_LIMIT)
  );

  const andConditions = [];
  if (fromDate) {
    const fromYear = fromDate.getUTCFullYear();
    const fromMonth = fromDate.getUTCMonth() + 1;
    andConditions.push({
      OR: [
        { year: { gt: fromYear } },
        { year: fromYear, month: { gte: fromMonth } },
      ],
    });
  }
  if (toDate) {
    const toYear = toDate.getUTCFullYear();
    const toMonth = toDate.getUTCMonth() + 1;
    andConditions.push({
      OR: [
        { year: { lt: toYear } },
        { year: toYear, month: { lte: toMonth } },
      ],
    });
  }
  if (department) {
    andConditions.push({
      user: {
        profile: {
          is: { department: { equals: department, mode: 'insensitive' } },
        },
      },
    });
  }
  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const [totalCount, records] = await Promise.all([
    prisma.payslip.count({ where }),
    prisma.payslip.findMany({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { user: { firstName: 'asc' } }],
      ...(isCsv ? {} : { take: limit }),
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
    }),
  ]);

  const columns = [
    { key: 'period', label: 'Period' },
    { key: 'employeeId', label: 'Employee ID' },
    { key: 'employeeName', label: 'Employee Name' },
    { key: 'department', label: 'Department' },
    { key: 'workingDays', label: 'Working Days' },
    { key: 'paidDays', label: 'Paid Days' },
    { key: 'lopDays', label: 'LOP Days' },
    { key: 'basicSalary', label: 'Basic Salary' },
    { key: 'allowances', label: 'Allowances' },
    { key: 'grossSalary', label: 'Gross Salary' },
    { key: 'deductions', label: 'Deductions' },
    { key: 'lopDeduction', label: 'LOP Deduction' },
    { key: 'netSalary', label: 'Net Salary' },
    { key: 'status', label: 'Status' },
  ];

  const rows = records.map((p) => ({
    period: `${p.year}-${String(p.month).padStart(2, '0')}`,
    employeeId: p.user?.profile?.employeeId || '',
    employeeName: p.user ? `${p.user.firstName} ${p.user.lastName}`.trim() : '',
    department: p.user?.profile?.department || '',
    workingDays: p.workingDays,
    paidDays: p.paidDays,
    lopDays: p.lopDays,
    basicSalary: p.basicSalary,
    allowances: p.allowances,
    grossSalary: p.grossSalary,
    deductions: p.deductions,
    lopDeduction: p.lopDeduction,
    netSalary: p.netSalary,
    status: p.status,
  }));

  if (isCsv) {
    const csv = buildCsv(
      columns.map((c) => c.label),
      rows.map((row) => columns.map((c) => row[c.key]))
    );
    return {
      isCsv: true,
      csv,
      filename: `dayflow-payroll-report-${formatDateOnly(new Date())}.csv`,
    };
  }

  return {
    isCsv: false,
    reportType: 'payroll',
    columns,
    rows,
    totalCount,
  };
};

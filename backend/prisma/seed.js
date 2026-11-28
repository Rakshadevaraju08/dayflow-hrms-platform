/**
 * Dayflow HRMS – database seed
 * Place at: backend/prisma/seed.js
 * Run:      cd backend && npx prisma db seed     (or: node prisma/seed.js)
 *
 * Idempotent: users & holidays are upserted; attendance + leave + audit rows
 * of the seeded users are wiped and regenerated on every run.
 *
 * Login credentials after seeding
 *   HR / Admin : admin@dayflow.com      /  Admin@123
 *   HR         : hr.priya@dayflow.com   /  Admin@123
 *   Employees  : <any email below>      /  Employee@123
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const prisma = require('../src/config/prisma');
const { LATE_AFTER } = require('../src/config/attendance');
const { LEAVE_ALLOCATIONS, BALANCE_LEAVE_TYPES } = require('../src/config/leave');
const { computeMonthlyPayslipsData } = require('../src/services/payrollService');
const {
  getLocalParts,
  toLocalDateOnly,
  parseDateOnlyString,
  formatDateOnly,
  isWeekendDateOnly,
  isAfterLocalTime,
  localDateTimeToUtc,
} = require('../src/utils/dateTimezone');

// Refuse to run in production unless explicitly forced
if (env.NODE_ENV === 'production' && process.env.SEED_FORCE !== 'true') {
  console.error('❌ Refusing to run seed when NODE_ENV=production. Set SEED_FORCE=true to override.');
  process.exit(1);
}

// ---------- helpers ----------
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260101);

const now = new Date();
const todayLocal = toLocalDateOnly(now, env.APP_TIMEZONE);
const localNowParts = getLocalParts(now, env.APP_TIMEZONE);
const currentYear = localNowParts.year;

const localDay = (offset = 0) =>
  new Date(
    Date.UTC(
      todayLocal.getUTCFullYear(),
      todayLocal.getUTCMonth(),
      todayLocal.getUTCDate() + offset
    )
  );
const atLocalTime = (dayOnly, hour, minute) =>
  localDateTimeToUtc(
    formatDateOnly(dayOnly),
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    env.APP_TIMEZONE
  );
const key = (d) => formatDateOnly(d);

// ---------- Indian public holidays (current year) ----------
const indianHolidays = [
  [`${currentYear}-01-26`, 'Republic Day'],
  [`${currentYear}-03-04`, 'Holi'],
  [`${currentYear}-04-03`, 'Good Friday'],
  [`${currentYear}-04-14`, 'Dr. B. R. Ambedkar Jayanti'],
  [`${currentYear}-05-01`, 'Labour Day'],
  [`${currentYear}-08-15`, 'Independence Day'],
  [`${currentYear}-10-02`, 'Gandhi Jayanti'],
  [`${currentYear}-10-20`, 'Dussehra'],
  [`${currentYear}-11-09`, 'Diwali Holiday'],
  [`${currentYear}-11-24`, 'Guru Nanak Jayanti'],
  [`${currentYear}-12-25`, 'Christmas Day'],
];

// ---------- people ----------
const HR_PASSWORD = 'Admin@123';
const EMP_PASSWORD = 'Employee@123';

const people = [
  ['HR', 'Aarav', 'Sharma', 'admin@dayflow.com', 'Human Resources', 'HR Director', 'Full-time', 120000, 30000, 18000, 'Male', 'Bengaluru', 'Karnataka', -1500],
  ['HR', 'Priya', 'Nair', 'hr.priya@dayflow.com', 'Human Resources', 'HR Manager', 'Full-time', 85000, 20000, 12000, 'Female', 'Bengaluru', 'Karnataka', -1100],
  ['EMPLOYEE', 'Rohan', 'Mehta', 'rohan.mehta@dayflow.com', 'Engineering', 'Senior Software Engineer', 'Full-time', 110000, 25000, 15000, 'Male', 'Pune', 'Maharashtra', -1300],
  ['EMPLOYEE', 'Ananya', 'Iyer', 'ananya.iyer@dayflow.com', 'Engineering', 'Frontend Engineer', 'Full-time', 80000, 18000, 10500, 'Female', 'Chennai', 'Tamil Nadu', -700],
  ['EMPLOYEE', 'Vikram', 'Singh', 'vikram.singh@dayflow.com', 'Engineering', 'Backend Engineer', 'Full-time', 90000, 20000, 12000, 'Male', 'Hyderabad', 'Telangana', -900],
  ['EMPLOYEE', 'Sneha', 'Reddy', 'sneha.reddy@dayflow.com', 'Engineering', 'QA Engineer', 'Full-time', 65000, 14000, 8500, 'Female', 'Hyderabad', 'Telangana', -500],
  ['EMPLOYEE', 'Karthik', 'Rao', 'karthik.rao@dayflow.com', 'Design', 'Product Designer', 'Full-time', 78000, 16000, 10000, 'Male', 'Bengaluru', 'Karnataka', -600],
  ['EMPLOYEE', 'Divya', 'Menon', 'divya.menon@dayflow.com', 'Marketing', 'Marketing Manager', 'Full-time', 95000, 22000, 13000, 'Female', 'Kochi', 'Kerala', -1000],
  ['EMPLOYEE', 'Arjun', 'Patel', 'arjun.patel@dayflow.com', 'Sales', 'Sales Executive', 'Full-time', 60000, 15000, 7500, 'Male', 'Ahmedabad', 'Gujarat', -400],
  ['EMPLOYEE', 'Meera', 'Kapoor', 'meera.kapoor@dayflow.com', 'Sales', 'Account Manager', 'Full-time', 82000, 18000, 11000, 'Female', 'Delhi', 'Delhi', -800],
  ['EMPLOYEE', 'Rahul', 'Verma', 'rahul.verma@dayflow.com', 'Finance', 'Financial Analyst', 'Full-time', 72000, 15000, 9500, 'Male', 'Mumbai', 'Maharashtra', -650],
  ['EMPLOYEE', 'Neha', 'Joshi', 'neha.joshi@dayflow.com', 'Finance', 'Accountant', 'Full-time', 55000, 12000, 7000, 'Female', 'Mumbai', 'Maharashtra', -300],
  ['EMPLOYEE', 'Sanjay', 'Kumar', 'sanjay.kumar@dayflow.com', 'Operations', 'Operations Lead', 'Full-time', 88000, 19000, 11500, 'Male', 'Bengaluru', 'Karnataka', -1200],
  ['EMPLOYEE', 'Pooja', 'Desai', 'pooja.desai@dayflow.com', 'Engineering', 'Software Engineering Intern', 'Intern', 25000, 3000, 0, 'Female', 'Pune', 'Maharashtra', -45],
  ['EMPLOYEE', 'Aditya', 'Bose', 'aditya.bose@dayflow.com', 'Design', 'UX Researcher', 'Contract', 70000, 10000, 5000, 'Male', 'Kolkata', 'West Bengal', -20],
];

// ---------- leave plan (offsets relative to today) ----------
const leavePlan = [
  ['rohan.mehta@dayflow.com', 'PAID', -25, -23, 'APPROVED', 'Family function out of town', 'Approved. Enjoy!'],
  ['rohan.mehta@dayflow.com', 'SICK', 6, 7, 'PENDING', 'Dental procedure', null],
  ['ananya.iyer@dayflow.com', 'SICK', -12, -11, 'APPROVED', 'Viral fever', 'Get well soon.'],
  ['ananya.iyer@dayflow.com', 'PAID', 14, 18, 'PENDING', 'Vacation to Goa', null],
  ['vikram.singh@dayflow.com', 'PAID', -30, -28, 'APPROVED', "Sister's wedding", 'Approved.'],
  ['vikram.singh@dayflow.com', 'UNPAID', -6, -6, 'REJECTED', 'Personal errand', 'Sprint release day – please reschedule.'],
  ['sneha.reddy@dayflow.com', 'PAID', 3, 5, 'PENDING', 'Visiting hometown', null],
  ['karthik.rao@dayflow.com', 'SICK', -3, -2, 'APPROVED', 'Migraine', 'Take rest.'],
  ['divya.menon@dayflow.com', 'PAID', 20, 27, 'PENDING', 'Annual family trip', null],
  ['divya.menon@dayflow.com', 'PAID', -40, -38, 'APPROVED', 'Festival break', 'Approved.'],
  ['arjun.patel@dayflow.com', 'UNPAID', 8, 12, 'PENDING', 'Personal reasons', null],
  ['meera.kapoor@dayflow.com', 'SICK', -9, -8, 'APPROVED', 'Food poisoning', 'Approved.'],
  ['meera.kapoor@dayflow.com', 'PAID', 30, 32, 'REJECTED', 'Short getaway', 'Quarter-end client reviews – not possible.'],
  ['rahul.verma@dayflow.com', 'PAID', -15, -14, 'APPROVED', 'House shifting', 'Approved.'],
  ['neha.joshi@dayflow.com', 'PAID', 1, 2, 'APPROVED', "Cousin's engagement", 'Approved.'],
  ['sanjay.kumar@dayflow.com', 'SICK', -20, -19, 'REJECTED', 'Back pain', 'Please attach a medical certificate and re-apply.'],
  ['sanjay.kumar@dayflow.com', 'PAID', 10, 11, 'PENDING', 'Passport appointment', null],
  ['pooja.desai@dayflow.com', 'UNPAID', 4, 4, 'PENDING', 'College exam', null],
  ['hr.priya@dayflow.com', 'PAID', 12, 13, 'PENDING', 'Personal', null],
];

async function main() {
  console.log('🌱 Seeding Dayflow HRMS ...');
  const hrHash = await bcrypt.hash(HR_PASSWORD, 10);
  const empHash = await bcrypt.hash(EMP_PASSWORD, 10);

  // ----- holidays -----
  const holidayDates = new Set();
  for (const [dateStr, name] of indianHolidays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const holidayDate = new Date(Date.UTC(y, m - 1, d));
    holidayDates.add(dateStr);
    await prisma.holiday.upsert({
      where: { date: holidayDate },
      update: { name },
      create: { date: holidayDate, name },
    });
  }

  // ----- users + profiles -----
  const users = {};
  let seq = 1;
  for (const p of people) {
    const [
      role, firstName, lastName, email, department, designation, employmentType,
      basic, allowances, deductions, gender, city, state, joinOffset,
    ] = p;
    const empCode = `DF-${String(seq++).padStart(4, '0')}`;
    const passwordHash = role === 'HR' ? hrHash : empHash;

    const user = await prisma.user.upsert({
      where: { email },
      update: {
        firstName,
        lastName,
        role,
        passwordHash,
        isVerified: true,
        isActive: true,
        deactivatedAt: null,
        preferences: null,
      },
      create: {
        firstName,
        lastName,
        email,
        role,
        passwordHash,
        isVerified: true,
        isActive: true,
        deactivatedAt: null,
        preferences: null,
      },
    });

    const profileData = {
      phone: `+91 9${String(800000000 + seq * 1234567).slice(0, 9)}`,
      address: `${10 + seq}, MG Road`,
      city,
      state,
      dateOfBirth: new Date(Date.UTC(1988 + (seq % 10), seq % 12, 5 + (seq % 20))),
      gender,
      maritalStatus: seq % 3 === 0 ? 'Married' : 'Single',
      emergencyContactName: `${lastName} (Family)`,
      emergencyContactPhone: `+91 98${String(10000000 + seq * 7654321).slice(0, 8)}`,
      emergencyContactEmail: `family.${lastName.toLowerCase()}@example.com`,
      employeeId: empCode,
      department,
      designation,
      joiningDate: localDay(joinOffset),
      employmentType,
      manager: role === 'HR' ? 'Board of Directors' : 'Priya Nair',
      location: city,
      probationPeriod: employmentType === 'Intern' ? '1 month' : '3 months',
      noticePeriod: employmentType === 'Intern' ? '15 days' : '60 days',
      basicSalary: basic,
      allowances,
      deductions,
      netSalary: basic + allowances - deductions,
      salaryEffectiveDate: localDay(Math.min(joinOffset + 90, -10)),
    };

    await prisma.employeeProfile.upsert({
      where: { userId: user.id },
      update: profileData,
      create: { userId: user.id, ...profileData },
    });
    users[email] = user;
  }
  const ids = Object.values(users).map((u) => u.id);

  // ----- reset transactional data of seeded users -----
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.payslip.deleteMany({
    where: {
      OR: [{ userId: { in: ids } }, { generatedById: { in: ids } }],
    },
  });
  await prisma.authToken.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.attendance.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.leaveRequest.deleteMany({ where: { userId: { in: ids } } });
  await prisma.leaveBalance.deleteMany({ where: { userId: { in: ids } } });

  // ----- leave requests -----
  const hrActor = users['admin@dayflow.com'];
  const approvedLeaveDays = {};
  const approvedLeaveTypeByUserDate = {};
  const usedLeaveDays = {}; // `${userId}:${year}:${type}` -> number
  const leaveRows = [];
  for (const [email, type, s, e, status, reason, remark] of leavePlan) {
    const user = users[email];
    if (!user) continue;
    const start = localDay(s);
    const end = localDay(e);

    const workingDates = [];
    for (let d = s; d <= e; d += 1) {
      const day = localDay(d);
      if (isWeekendDateOnly(day) || holidayDates.has(key(day))) continue;
      workingDates.push(day);
    }

    const isDecided = status === 'APPROVED' || status === 'REJECTED';
    leaveRows.push({
      userId: user.id,
      type,
      startDate: start,
      endDate: end,
      days: workingDates.length,
      reason,
      status,
      remarks: remark,
      decidedById: isDecided && hrActor ? hrActor.id : null,
      decidedAt: isDecided ? localDay(Math.min(s - 1, -1)) : null,
      createdAt: localDay(Math.min(s - 3, -1)),
    });

    if (status === 'APPROVED') {
      approvedLeaveDays[user.id] ??= new Set();
      approvedLeaveTypeByUserDate[user.id] ??= new Map();
      for (const workDay of workingDates) {
        const workKey = key(workDay);
        approvedLeaveDays[user.id].add(workKey);
        approvedLeaveTypeByUserDate[user.id].set(workKey, type);
        if (BALANCE_LEAVE_TYPES.includes(type)) {
          const yearKey = `${user.id}:${workDay.getUTCFullYear()}:${type}`;
          usedLeaveDays[yearKey] = (usedLeaveDays[yearKey] || 0) + 1;
        }
      }
    }
  }
  await prisma.leaveRequest.createMany({ data: leaveRows });

  // ----- leave balances (current year) -----
  const balanceRows = [];
  for (const user of Object.values(users)) {
    for (const type of BALANCE_LEAVE_TYPES) {
      const used = usedLeaveDays[`${user.id}:${currentYear}:${type}`] || 0;
      balanceRows.push({
        userId: user.id,
        year: currentYear,
        type,
        allocated: LEAVE_ALLOCATIONS[type],
        used,
      });
    }
  }
  await prisma.leaveBalance.createMany({ data: balanceRows });

  // ----- audit logs -----
  const seededLeaves = await prisma.leaveRequest.findMany({
    where: { userId: { in: ids }, status: { in: ['APPROVED', 'REJECTED'] } },
    select: { id: true, userId: true, status: true, remarks: true },
  });
  const auditRows = [
    ...Object.values(users).map((u) => ({
      actorId: hrActor ? hrActor.id : u.id,
      action: 'EMPLOYEE_CREATED',
      entity: 'User',
      entityId: u.id,
      meta: { email: u.email, role: u.role, source: 'seed' },
    })),
    ...seededLeaves.map((l) => ({
      actorId: hrActor ? hrActor.id : null,
      action: l.status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      entity: 'LeaveRequest',
      entityId: l.id,
      meta: { userId: l.userId, adminComment: l.remarks },
    })),
  ];
  await prisma.auditLog.createMany({ data: auditRows });

  // ----- attendance (covering previous 2 months + current month, skipping weekends & holidays) -----
  const joinOffsetByEmail = Object.fromEntries(people.map((p) => [p[3], p[13]]));
  const twoMonthsAgoStart = new Date(
    Date.UTC(localNowParts.year, localNowParts.month - 3, 1)
  );
  const twoMonthsAgoOffset = Math.round(
    (twoMonthsAgoStart.getTime() - todayLocal.getTime()) / 86400000
  );
  const historyStartOffset = Math.min(-45, twoMonthsAgoOffset);

  const attendanceRows = [];
  const todayKey = key(todayLocal);
  for (const user of Object.values(users)) {
    const userStartOffset = Math.max(
      historyStartOffset,
      joinOffsetByEmail[user.email] ?? historyStartOffset
    );
    for (let off = userStartOffset; off <= 0; off += 1) {
      const day = localDay(off);
      if (isWeekendDateOnly(day)) continue;
      const k = key(day);
      if (holidayDates.has(k)) continue;

      if (approvedLeaveDays[user.id]?.has(k)) {
        const leaveType = approvedLeaveTypeByUserDate[user.id]?.get(k) || 'PAID';
        attendanceRows.push({
          employeeId: user.id,
          date: day,
          status: 'LEAVE',
          workMinutes: null,
          isLate: false,
          source: 'SYSTEM',
          note: `Approved ${leaveType} leave`,
        });
        continue;
      }

      if (off === 0) {
        const r = rand();
        if (r < 0.7) {
          const checkIn = atLocalTime(day, 9, Math.floor(rand() * 40));
          const checkOut =
            localNowParts.hour >= 18 && rand() < 0.25
              ? atLocalTime(day, 17, 30 + Math.floor(rand() * 25))
              : null;
          const workMinutes = checkOut
            ? Math.round((checkOut.getTime() - checkIn.getTime()) / 60000)
            : null;
          attendanceRows.push({
            employeeId: user.id,
            date: day,
            status: 'PRESENT',
            checkIn,
            checkOut,
            workMinutes,
            isLate: isAfterLocalTime(checkIn, LATE_AFTER, env.APP_TIMEZONE),
            source: 'SELF',
          });
        }
        continue;
      }

      const r = rand();
      if (r < 0.80) {
        const checkIn = atLocalTime(day, 9, Math.floor(rand() * 45)); // 09:00–09:44 local
        const checkOut = atLocalTime(day, 17 + Math.floor(rand() * 2), Math.floor(rand() * 60));
        attendanceRows.push({
          employeeId: user.id,
          date: day,
          status: 'PRESENT',
          checkIn,
          checkOut,
          workMinutes: Math.round((checkOut.getTime() - checkIn.getTime()) / 60000),
          isLate: isAfterLocalTime(checkIn, LATE_AFTER, env.APP_TIMEZONE),
          source: 'SELF',
        });
      } else if (r < 0.89) {
        const checkIn = atLocalTime(day, 9, Math.floor(rand() * 30));
        const checkOut = atLocalTime(day, 13, 15 + Math.floor(rand() * 30));
        attendanceRows.push({
          employeeId: user.id,
          date: day,
          status: 'HALF_DAY',
          checkIn,
          checkOut,
          workMinutes: Math.round((checkOut.getTime() - checkIn.getTime()) / 60000),
          isLate: isAfterLocalTime(checkIn, LATE_AFTER, env.APP_TIMEZONE),
          source: 'SELF',
        });
      } else if (r < 0.95) {
        attendanceRows.push({
          employeeId: user.id,
          date: day,
          status: 'ABSENT',
          workMinutes: null,
          isLate: false,
          source: 'SYSTEM',
        });
      } else {
        const checkIn = atLocalTime(day, 10, 15 + Math.floor(rand() * 40)); // late arrival
        const checkOut = atLocalTime(day, 18, 30 + Math.floor(rand() * 30));
        attendanceRows.push({
          employeeId: user.id,
          date: day,
          status: 'PRESENT',
          checkIn,
          checkOut,
          workMinutes: Math.round((checkOut.getTime() - checkIn.getTime()) / 60000),
          isLate: isAfterLocalTime(checkIn, LATE_AFTER, env.APP_TIMEZONE),
          source: 'SELF',
        });
      }
    }
    // Ensure future approved leave days also have LEAVE attendance rows
    for (const leaveKey of approvedLeaveDays[user.id] || []) {
      if (leaveKey > todayKey) {
        const leaveType = approvedLeaveTypeByUserDate[user.id]?.get(leaveKey) || 'PAID';
        attendanceRows.push({
          employeeId: user.id,
          date: parseDateOnlyString(leaveKey),
          status: 'LEAVE',
          workMinutes: null,
          isLate: false,
          source: 'SYSTEM',
          note: `Approved ${leaveType} leave`,
        });
      }
    }
  }
  await prisma.attendance.createMany({ data: attendanceRows, skipDuplicates: true });

  // ----- payslips (previous 2 months computed from seeded attendance) -----
  const payslipRows = [];
  for (const monthOffset of [-2, -1]) {
    const periodDate = new Date(
      Date.UTC(localNowParts.year, localNowParts.month - 1 + monthOffset, 1)
    );
    const pMonth = periodDate.getUTCMonth() + 1;
    const pYear = periodDate.getUTCFullYear();
    const { computed } = await computeMonthlyPayslipsData({
      month: pMonth,
      year: pYear,
      userIds: ids,
    });
    const isPaidMonth = monthOffset === -2;
    const paidAtDate = isPaidMonth
      ? new Date(Date.UTC(pYear, pMonth, 1, 9, 0, 0))
      : null;

    for (const item of computed) {
      payslipRows.push({
        ...item,
        status: isPaidMonth ? 'PAID' : 'FINALIZED',
        paidAt: paidAtDate,
        generatedById: hrActor ? hrActor.id : ids[0],
      });
    }
  }
  await prisma.payslip.createMany({ data: payslipRows });

  // ----- notifications (demo notifications for a few employees) -----
  const notificationSeeds = [
    users['rohan.mehta@dayflow.com'] && {
      userId: users['rohan.mehta@dayflow.com'].id,
      type: 'LEAVE_APPROVED',
      title: 'Leave Request Approved',
      body: 'Your paid leave request was approved: "Approved. Enjoy!"',
      link: '/leave',
      readAt: null,
      createdAt: new Date(Date.now() - 10 * 60 * 1000),
    },
    users['rohan.mehta@dayflow.com'] && {
      userId: users['rohan.mehta@dayflow.com'].id,
      type: 'PAYSLIP_FINALIZED',
      title: 'Payslip Finalized',
      body: 'Your latest monthly payslip is finalized and ready to view.',
      link: '/salary',
      readAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    },
    users['ananya.iyer@dayflow.com'] && {
      userId: users['ananya.iyer@dayflow.com'].id,
      type: 'COMPANY_ANNOUNCEMENT',
      title: 'Welcome to Dayflow Portal',
      body: 'Check out the updated Attendance Calendar and Monthly Payslip PDF downloads.',
      link: '/notifications',
      readAt: null,
      createdAt: new Date(Date.now() - 45 * 60 * 1000),
    },
    users['vikram.singh@dayflow.com'] && {
      userId: users['vikram.singh@dayflow.com'].id,
      type: 'LEAVE_REJECTED',
      title: 'Leave Request Rejected',
      body: 'Your unpaid leave request was rejected: "Sprint release day – please reschedule."',
      link: '/leave',
      readAt: null,
      createdAt: new Date(Date.now() - 90 * 60 * 1000),
    },
  ].filter(Boolean);

  await prisma.notification.createMany({ data: notificationSeeds });

  console.log(
    `✅ Holidays: ${indianHolidays.length}  | Users: ${people.length}  | Balances: ${balanceRows.length}  | Leaves: ${leaveRows.length}  | Attendance rows: ${attendanceRows.length}  | Payslips: ${payslipRows.length}  | Notifications: ${notificationSeeds.length}`
  );
  console.log('\n🔐 Credentials');
  console.log('   HR/Admin : admin@dayflow.com / Admin@123');
  console.log('   HR       : hr.priya@dayflow.com / Admin@123');
  console.log('   Employee : rohan.mehta@dayflow.com / Employee@123  (all employees share this password)');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

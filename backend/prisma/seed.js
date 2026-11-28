/**
 * Dayflow HRMS – database seed
 * Place at: backend/prisma/seed.js
 * Run:      cd backend && npx prisma db seed     (or: node prisma/seed.js)
 *
 * Idempotent: users are upserted by email; attendance + leave rows of the
 * seeded users are wiped and regenerated on every run.
 *
 * Login credentials after seeding
 *   HR / Admin : admin@dayflow.com      /  Admin@123
 *   HR         : hr.priya@dayflow.com   /  Admin@123
 *   Employees  : <any email below>      /  Employee@123
 */
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const prisma = require('../src/config/prisma');

// Refuse to run in production unless explicitly forced
if (env.NODE_ENV === 'production' && process.env.SEED_FORCE !== 'true') {
  console.error('❌ Refusing to run seed when NODE_ENV=production. Set SEED_FORCE=true to override.');
  process.exit(1);
}

// ---------- helpers ----------
// Deterministic RNG so every run produces the same data
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260101);

const now = new Date();
const utcDay = (offset = 0) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
const isWeekend = (d) => [0, 6].includes(d.getUTCDay());
const atTime = (day, hour, minute) =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute));
const key = (d) => d.toISOString().slice(0, 10);

// ---------- people ----------
const HR_PASSWORD = 'Admin@123';
const EMP_PASSWORD = 'Employee@123';

const people = [
  // role, firstName, lastName, email, dept, designation, type, basic, allowances, deductions, gender, city, state, joinOffsetDays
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
// [email, type, startOffset, endOffset, status, reason, hrRemark]
const leavePlan = [
  ['rohan.mehta@dayflow.com', 'PAID', -25, -23, 'APPROVED', 'Family function out of town', 'Approved. Enjoy!'],
  ['rohan.mehta@dayflow.com', 'SICK', 6, 7, 'PENDING', 'Dental procedure', null],
  ['ananya.iyer@dayflow.com', 'SICK', -12, -11, 'APPROVED', 'Viral fever', 'Get well soon.'],
  ['ananya.iyer@dayflow.com', 'PAID', 14, 18, 'PENDING', 'Vacation to Goa', null],
  ['vikram.singh@dayflow.com', 'PAID', -30, -28, 'APPROVED', 'Sister\'s wedding', 'Approved.'],
  ['vikram.singh@dayflow.com', 'UNPAID', -6, -6, 'REJECTED', 'Personal errand', 'Sprint release day – please reschedule.'],
  ['sneha.reddy@dayflow.com', 'PAID', 3, 5, 'PENDING', 'Visiting hometown', null],
  ['karthik.rao@dayflow.com', 'SICK', -3, -2, 'APPROVED', 'Migraine', 'Take rest.'],
  ['divya.menon@dayflow.com', 'PAID', 20, 27, 'PENDING', 'Annual family trip', null],
  ['divya.menon@dayflow.com', 'PAID', -40, -38, 'APPROVED', 'Festival break', 'Approved.'],
  ['arjun.patel@dayflow.com', 'UNPAID', 8, 12, 'PENDING', 'Personal reasons', null],
  ['meera.kapoor@dayflow.com', 'SICK', -9, -8, 'APPROVED', 'Food poisoning', 'Approved.'],
  ['meera.kapoor@dayflow.com', 'PAID', 30, 32, 'REJECTED', 'Short getaway', 'Quarter-end client reviews – not possible.'],
  ['rahul.verma@dayflow.com', 'PAID', -15, -14, 'APPROVED', 'House shifting', 'Approved.'],
  ['neha.joshi@dayflow.com', 'PAID', 1, 2, 'APPROVED', 'Cousin\'s engagement', 'Approved.'],
  ['sanjay.kumar@dayflow.com', 'SICK', -20, -19, 'REJECTED', 'Back pain', 'Please attach a medical certificate and re-apply.'],
  ['sanjay.kumar@dayflow.com', 'PAID', 10, 11, 'PENDING', 'Passport appointment', null],
  ['pooja.desai@dayflow.com', 'UNPAID', 4, 4, 'PENDING', 'College exam', null],
  ['hr.priya@dayflow.com', 'PAID', 12, 13, 'PENDING', 'Personal', null],
];

async function main() {
  console.log('🌱 Seeding Dayflow HRMS ...');
  const hrHash = await bcrypt.hash(HR_PASSWORD, 10);
  const empHash = await bcrypt.hash(EMP_PASSWORD, 10);

  // ----- users + profiles -----
  const users = {};
  let seq = 1;
  for (const p of people) {
    const [role, firstName, lastName, email, department, designation, employmentType,
      basic, allowances, deductions, gender, city, state, joinOffset] = p;
    const empCode = `DF-${String(seq++).padStart(4, '0')}`;
    const passwordHash = role === 'HR' ? hrHash : empHash;

    const user = await prisma.user.upsert({
      where: { email },
      update: { firstName, lastName, role, passwordHash, isVerified: true },
      create: { firstName, lastName, email, role, passwordHash, isVerified: true },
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
      joiningDate: utcDay(joinOffset),
      employmentType,
      manager: role === 'HR' ? 'Board of Directors' : 'Priya Nair',
      location: city,
      probationPeriod: employmentType === 'Intern' ? '1 month' : '3 months',
      noticePeriod: employmentType === 'Intern' ? '15 days' : '60 days',
      basicSalary: basic,
      allowances,
      deductions,
      netSalary: basic + allowances - deductions,
      salaryEffectiveDate: utcDay(Math.min(joinOffset + 90, -10)),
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
  await prisma.attendance.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.leaveRequest.deleteMany({ where: { userId: { in: ids } } });

  // ----- leave requests -----
  const approvedLeaveDays = {}; // userId -> Set(yyyy-mm-dd)
  const leaveRows = [];
  for (const [email, type, s, e, status, reason, remark] of leavePlan) {
    const user = users[email];
    if (!user) continue;
    const start = utcDay(s);
    const end = utcDay(e);
    leaveRows.push({
      userId: user.id,
      type,
      startDate: start,
      endDate: end,
      reason,
      status,
      remarks: remark,
      createdAt: utcDay(Math.min(s - 3, -1)),
    });
    if (status === 'APPROVED') {
      approvedLeaveDays[user.id] ??= new Set();
      for (let d = s; d <= e; d++) approvedLeaveDays[user.id].add(key(utcDay(d)));
    }
  }
  await prisma.leaveRequest.createMany({ data: leaveRows });

  // ----- attendance (last 45 days incl. today) -----
  const attendanceRows = [];
  for (const user of Object.values(users)) {
    for (let off = -45; off <= 0; off++) {
      const day = utcDay(off);
      if (isWeekend(day)) continue;
      const k = key(day);

      if (approvedLeaveDays[user.id]?.has(k)) {
        attendanceRows.push({ employeeId: user.id, date: day, status: 'LEAVE' });
        continue;
      }

      if (off === 0) {
        // Today: ~70% already checked in, ~25% of those already checked out
        const r = rand();
        if (r < 0.7) {
          const checkIn = atTime(day, 9, Math.floor(rand() * 40));
          attendanceRows.push({
            employeeId: user.id, date: day, status: 'PRESENT', checkIn,
            checkOut: now.getUTCHours() >= 13 && rand() < 0.25 ? atTime(day, now.getUTCHours() - 1, 30) : null,
          });
        }
        continue;
      }

      const r = rand();
      if (r < 0.80) {
        attendanceRows.push({
          employeeId: user.id, date: day, status: 'PRESENT',
          checkIn: atTime(day, 9, Math.floor(rand() * 45)),            // 09:00–09:44
          checkOut: atTime(day, 17 + Math.floor(rand() * 2), Math.floor(rand() * 60)), // 17:xx–18:xx
        });
      } else if (r < 0.89) {
        attendanceRows.push({
          employeeId: user.id, date: day, status: 'HALF_DAY',
          checkIn: atTime(day, 9, Math.floor(rand() * 30)),
          checkOut: atTime(day, 13, Math.floor(rand() * 30)),
        });
      } else if (r < 0.95) {
        attendanceRows.push({ employeeId: user.id, date: day, status: 'ABSENT' });
      } else {
        attendanceRows.push({
          employeeId: user.id, date: day, status: 'PRESENT',
          checkIn: atTime(day, 10, 15 + Math.floor(rand() * 40)),      // late arrival
          checkOut: atTime(day, 18, 30 + Math.floor(rand() * 30)),
        });
      }
    }
  }
  await prisma.attendance.createMany({ data: attendanceRows, skipDuplicates: true });

  console.log(`✅ Users: ${people.length}  | Leaves: ${leaveRows.length}  | Attendance rows: ${attendanceRows.length}`);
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

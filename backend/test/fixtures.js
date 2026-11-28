const bcrypt = require('bcryptjs');

const TABLES = [
  '"Notification"',
  '"Payslip"',
  '"AuthToken"',
  '"AuditLog"',
  '"Attendance"',
  '"LeaveRequest"',
  '"LeaveBalance"',
  '"Holiday"',
  '"Document"',
  '"EmployeeProfile"',
  '"User"',
];

const nextWeekday = (from, days) => {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() + days);
  while ([0, 6].includes(date.getUTCDay())) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};

const seedTestData = async (prisma) => {
  const passwordHash = await bcrypt.hash('TestPass@123', 4);
  const createUser = async (firstName, email, role, employeeId) => {
    const user = await prisma.user.create({
      data: {
        firstName,
        lastName: role === 'HR' ? 'Admin' : 'Test',
        email,
        passwordHash,
        role,
        isVerified: true,
        profile: {
          create: {
            employeeId,
            department: role === 'HR' ? 'People' : 'Engineering',
            designation: role === 'HR' ? 'HR Manager' : 'Engineer',
            joiningDate: new Date('2020-01-01T00:00:00.000Z'),
            basicSalary: role === 'HR' ? 80000 : 60000,
            allowances: 5000,
            deductions: 2000,
            netSalary: role === 'HR' ? 83000 : 63000,
          },
        },
      },
    });

    if (role === 'EMPLOYEE') {
      await prisma.leaveBalance.createMany({
        data: ['PAID', 'SICK'].map((type) => ({
          userId: user.id,
          year: new Date().getFullYear(),
          type,
          allocated: 10,
          used: 0,
        })),
      });
    }
    return user;
  };

  const hr = await createUser('Harper', 'hr@test.dayflow', 'HR', 'DF-HR-001');
  const employee = await createUser('Evan', 'employee@test.dayflow', 'EMPLOYEE', 'DF-EMP-001');
  const employee2 = await createUser('Emery', 'employee2@test.dayflow', 'EMPLOYEE', 'DF-EMP-002');
  const holiday = nextWeekday(new Date(), 30);
  await prisma.holiday.create({ data: { date: holiday, name: 'Test Holiday' } });

  return {
    hr,
    employee,
    employee2,
    holidayDate: holiday.toISOString().slice(0, 10),
  };
};

const resetAndSeedTestData = async (prisma) => {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES.join(', ')} CASCADE`);
  return seedTestData(prisma);
};

module.exports = { resetAndSeedTestData, seedTestData };

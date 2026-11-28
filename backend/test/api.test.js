const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/services/mailService', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue({ mocked: true }),
  sendPasswordResetEmail: jest.fn().mockResolvedValue({ mocked: true }),
  sendWelcomeCredentialsEmail: jest.fn().mockResolvedValue({ mocked: true }),
}));

jest.mock('../src/utils/payslipPdf', () => ({
  streamPayslipPdf: (_payslip, res) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="test-payslip.pdf"');
    return res.status(200).send(Buffer.from('%PDF-1.4 test fixture'));
  },
}));

const app = require('../src/app');
const prisma = require('../src/config/prisma');
const mailService = require('../src/services/mailService');

const auth = (user) => `Bearer ${jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;
const as = (user) => {
  const send = (method, path) => request(app)[method](path).set('Authorization', auth(user));
  return {
    get: (path) => send('get', path),
    post: (path) => send('post', path),
    put: (path) => send('put', path),
    patch: (path) => send('patch', path),
    delete: (path) => send('delete', path),
  };
};
const futureWeekdays = (count) => {
  const dates = [];
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  while (dates.length < count) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (![0, 6].includes(date.getUTCDay())) dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
};
const kolkataTime = (date, hour, minute = 0) =>
  new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('development CORS', () => {
  test('allows fallback Vite ports on loopback origins only', async () => {
    for (const origin of ['http://localhost:5175', 'http://127.0.0.1:5175']) {
      const preflight = await request(app)
        .options('/api/health')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'GET');
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    }

    const external = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example');
    expect(external.status).toBe(403);
  });
});

describe('authentication and role access', () => {
  test('signup always creates EMPLOYEE; login accepts correct credentials and rejects bad/deactivated users', async () => {
    const signup = await request(app).post('/api/auth/signup').send({ name: 'New Person', email: 'new@test.dayflow', password: 'HelloPass@123', role: 'HR' });
    expect(signup.status).toBe(201);
    expect(signup.body.data.user.role).toBe('EMPLOYEE');
    expect(mailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
    const verificationUrl = mailService.sendVerificationEmail.mock.calls[0][0].verifyUrl;
    const verificationToken = new URL(verificationUrl).searchParams.get('token');
    expect((await request(app).post('/api/auth/verify-email').send({ token: verificationToken })).status).toBe(200);
    expect((await request(app).post('/api/auth/verify-email').send({ token: verificationToken })).status).toBe(400);
    const good = await request(app).post('/api/auth/login').send({ email: 'employee@test.dayflow', password: 'TestPass@123' });
    expect(good.status).toBe(200);
    expect(good.body.data.token).toBeTruthy();
    expect((await request(app).post('/api/auth/login').send({ email: 'employee@test.dayflow', password: 'wrong' })).status).toBe(401);
    await prisma.user.update({ where: { id: testUsers.employee.id }, data: { isActive: false } });
    expect((await request(app).post('/api/auth/login').send({ email: 'employee@test.dayflow', password: 'TestPass@123' })).status).toBe(403);
  });

  test('JWT guard rejects missing, expired, and invalid JWTs', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const expired = jwt.sign({ userId: testUsers.employee.id }, process.env.JWT_SECRET, { expiresIn: -1 });
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', 'Bearer nonsense')).status).toBe(401);
  });

  test('EMPLOYEE is forbidden on HR routes and HR can load each route', async () => {
    const routes = [
      ['/api/employees', 'get'], ['/api/employees/stats', 'get'],
      [`/api/employees/${testUsers.employee.id}`, 'get'],
      [`/api/employees/${testUsers.employee.id}/documents`, 'get'],
      ['/api/leave', 'get'], ['/api/leave/summary', 'get'],
      [`/api/leave/balance/${testUsers.employee.id}`, 'get'],
      ['/api/attendance', 'get'], ['/api/attendance/summary', 'get'], ['/api/attendance/export', 'get'],
      ['/api/payroll', 'get'], ['/api/payroll/summary', 'get'], ['/api/payroll/payslips', 'get'],
      ['/api/dashboard/admin', 'get'], ['/api/reports/attendance', 'get'],
      ['/api/reports/leave', 'get'], ['/api/reports/payroll', 'get'],
    ];
    for (const [path, method] of routes) {
      const employeeResponse = await as(testUsers.employee)[method](path);
      expect(employeeResponse.status).toBe(403);
      const hrResponse = await as(testUsers.hr)[method](path);
      expect(hrResponse.status).toBe(200);
    }
    const mutations = [
      ['post', '/api/employees'],
      ['put', `/api/employees/${testUsers.employee.id}`],
      ['patch', `/api/employees/${testUsers.employee.id}/status`],
      ['post', `/api/employees/${testUsers.employee.id}/documents`],
      ['delete', `/api/employees/${testUsers.employee.id}/documents/00000000-0000-4000-8000-000000000001`],
      ['post', '/api/attendance/manual'],
      ['delete', '/api/attendance/00000000-0000-4000-8000-000000000001'],
      ['patch', '/api/leave/00000000-0000-4000-8000-000000000001/approve'],
      ['patch', '/api/leave/00000000-0000-4000-8000-000000000001/reject'],
      ['post', '/api/payroll/generate'],
      ['patch', '/api/payroll/payslips/bulk/finalize'],
      ['patch', '/api/payroll/payslips/bulk/pay'],
      ['patch', '/api/payroll/payslips/00000000-0000-4000-8000-000000000001/finalize'],
      ['patch', '/api/payroll/payslips/00000000-0000-4000-8000-000000000001/pay'],
      ['put', `/api/payroll/${testUsers.employee.id}`],
    ];
    for (const [method, path] of mutations) {
      expect((await as(testUsers.employee)[method](path)).status).toBe(403);
    }
    expect((await as(testUsers.employee).post('/api/notifications/announce').send({})).status).toBe(403);
    const announcement = await as(testUsers.hr).post('/api/notifications/announce').send({
      title: 'Test announcement',
      body: 'Test announcement body',
    });
    expect(announcement.status).toBe(201);
  });

  test('password reset token is single use', async () => {
    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'employee@test.dayflow' });
    expect(forgot.status).toBe(200);
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const resetUrl = mailService.sendPasswordResetEmail.mock.calls[0][0].resetUrl;
    const raw = new URL(resetUrl).searchParams.get('token');
    const reset = await request(app).post('/api/auth/reset-password').send({ token: raw, password: 'UpdatedPass@123' });
    expect(reset.status).toBe(200);
    expect((await request(app).post('/api/auth/reset-password').send({ token: raw, password: 'UpdatedPass@123' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 'employee@test.dayflow', password: 'UpdatedPass@123' })).status).toBe(200);
    const token = await prisma.authToken.findFirst({
      where: { userId: testUsers.employee.id, type: 'PASSWORD_RESET' },
    });
    expect(token.usedAt).toBeInstanceOf(Date);
  });

  test('profile, notification preferences, and password can be updated by the signed-in user', async () => {
    const profile = await as(testUsers.employee).get('/api/auth/me');
    expect(profile.status).toBe(200);
    expect(profile.body.data.email).toBe('employee@test.dayflow');

    const updatedProfile = await as(testUsers.employee).put('/api/auth/me').send({
      firstName: 'Evan Updated',
      lastName: 'Test',
    });
    expect(updatedProfile.status).toBe(200);
    expect(updatedProfile.body.data.firstName).toBe('Evan Updated');

    const defaults = await as(testUsers.employee).get('/api/auth/preferences');
    expect(defaults.body.data).toMatchObject({
      leaveApprovals: true,
      attendanceReminders: true,
      payrollUpdates: true,
      companyAnnouncements: true,
    });
    const updatedPreferences = await as(testUsers.employee)
      .put('/api/auth/preferences')
      .send({ leaveApprovals: false, companyAnnouncements: false });
    expect(updatedPreferences.status).toBe(200);
    expect(updatedPreferences.body.data).toMatchObject({
      leaveApprovals: false,
      attendanceReminders: true,
      payrollUpdates: true,
      companyAnnouncements: false,
    });

    expect((await as(testUsers.employee).post('/api/auth/change-password').send({
      currentPassword: 'wrong-password',
      newPassword: 'UpdatedPass@123',
    })).status).toBe(401);
    expect((await as(testUsers.employee).post('/api/auth/change-password').send({
      currentPassword: 'TestPass@123',
      newPassword: 'UpdatedPass@123',
    })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({
      email: 'employee@test.dayflow',
      password: 'UpdatedPass@123',
    })).status).toBe(200);
  });
});

describe('notification workflows', () => {
  test("users can list, read, and delete their notifications but not another employee's", async () => {
    const ownNotification = await prisma.notification.create({
      data: {
        userId: testUsers.employee.id,
        type: 'LEAVE_APPROVED',
        title: 'Leave approved',
        body: 'Your leave was approved.',
      },
    });
    const otherNotification = await prisma.notification.create({
      data: {
        userId: testUsers.employee2.id,
        type: 'ATTENDANCE_REMINDER',
        title: 'Reminder',
        body: 'Remember to check in.',
      },
    });

    const list = await as(testUsers.employee).get('/api/notifications?unread=1&page=1&limit=1');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(ownNotification.id);
    expect(list.body.meta).toMatchObject({ total: 1, unreadCount: 1, page: 1, limit: 1 });
    expect((await as(testUsers.employee).get('/api/notifications/unread-count')).body.data.unreadCount).toBe(1);

    expect((await as(testUsers.employee).patch(`/api/notifications/${ownNotification.id}/read`)).status).toBe(200);
    expect((await as(testUsers.employee).patch(`/api/notifications/${ownNotification.id}/read`)).status).toBe(200);
    expect((await as(testUsers.employee).patch(`/api/notifications/${otherNotification.id}/read`)).status).toBe(403);
    expect((await as(testUsers.employee).patch('/api/notifications/read-all')).body.data.updatedCount).toBe(0);
    expect((await as(testUsers.employee).get('/api/notifications?unread=false')).body.data).toHaveLength(1);

    expect((await as(testUsers.employee).delete(`/api/notifications/${ownNotification.id}`)).status).toBe(200);
    expect((await as(testUsers.employee).delete(`/api/notifications/${otherNotification.id}`)).status).toBe(403);
  });
});

describe('employee and attendance flows', () => {
  test('employee can search and paginate directory; salary is excluded from self profile edits', async () => {
    expect((await as(testUsers.employee).get('/api/employees/me')).status).toBe(200);
    expect((await as(testUsers.employee).get('/api/employees/me/documents')).status).toBe(200);
    expect((await as(testUsers.employee).get('/api/employees/directory')).status).toBe(200);
    const listing = await as(testUsers.hr).get('/api/employees?search=Evan&page=1&limit=1');
    expect(listing.status).toBe(200);
    expect(JSON.stringify(listing.body)).toContain('Evan');
    expect(listing.body.meta).toMatchObject({ page: 1, limit: 1, total: 1 });
    const before = await prisma.employeeProfile.findUnique({ where: { userId: testUsers.employee.id } });
    const update = await as(testUsers.employee).put('/api/employees/me').send({ phone: '+1 555 123 4567', basicSalary: 1 });
    expect(update.status).toBe(200);
    const after = await prisma.employeeProfile.findUnique({ where: { userId: testUsers.employee.id } });
    expect(after.basicSalary).toBe(before.basicSalary);
  });

  test('HR can create, update, search, and deactivate an employee', async () => {
    const created = await as(testUsers.hr).post('/api/employees').send({
      firstName: 'Taylor',
      lastName: 'Newhire',
      email: 'taylor@test.dayflow',
      department: 'Engineering',
      designation: 'QA Engineer',
      basicSalary: 45000,
      allowances: 5000,
      deductions: 1000,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.employeeId).toBeTruthy();
    const userId = created.body.data.userId;

    const search = await as(testUsers.hr).get('/api/employees?search=Taylor&page=1&limit=1');
    expect(search.status).toBe(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.meta).toMatchObject({ page: 1, limit: 1, total: 1 });

    const updated = await as(testUsers.hr).put(`/api/employees/${userId}`).send({
      department: 'People Operations',
      basicSalary: 50000,
    });
    expect(updated.status).toBe(200);
    expect(await prisma.employeeProfile.findUnique({ where: { userId } }))
      .toMatchObject({ department: 'People Operations', basicSalary: 50000 });

    const deactivated = await as(testUsers.hr).patch(`/api/employees/${userId}/status`).send({ isActive: false });
    expect(deactivated.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: userId } })).toMatchObject({ isActive: false });
  });

  test('attendance blocks weekends and holidays, records late check-in and checkout hours, supports manual override and idempotent absence', async () => {
    const weekend = await (async () => {
      jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'nextTick'] });
      jest.setSystemTime(kolkataTime('2026-11-28', 10));
      try {
        return await as(testUsers.employee).post('/api/attendance/check-in');
      } finally {
        jest.useRealTimers();
      }
    })();
    expect(weekend.status).toBe(400);

    const holidayResponse = await (async () => {
      jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'nextTick'] });
      jest.setSystemTime(kolkataTime(testUsers.holidayDate, 10));
      try {
        return await as(testUsers.employee).post('/api/attendance/check-in');
      } finally {
        jest.useRealTimers();
      }
    })();
    expect(holidayResponse.status).toBe(400);

    const workDate = futureWeekdays(8).pop();
    const checkInAndOut = await (async () => {
      jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'nextTick'] });
      jest.setSystemTime(kolkataTime(workDate, 10, 15));
      try {
        const checkIn = await as(testUsers.employee).post('/api/attendance/check-in');
        expect(checkIn.status).toBe(201);
        expect(checkIn.body.data.isLate).toBe(true);
        expect((await as(testUsers.employee).get('/api/attendance/today')).status).toBe(200);
        expect((await as(testUsers.employee).get('/api/attendance/me?month=2026-11')).status).toBe(200);
        expect((await as(testUsers.employee).post('/api/attendance/check-in')).status).toBe(409);
        jest.setSystemTime(kolkataTime(workDate, 18, 15));
        const checkOut = await as(testUsers.employee).post('/api/attendance/check-out');
        return { checkIn, checkOut };
      } finally {
        jest.useRealTimers();
      }
    })();
    expect(checkInAndOut.checkIn.body.data.date).toBe(workDate);
    expect(checkInAndOut.checkOut.status).toBe(200);
    expect(checkInAndOut.checkOut.body.data.workMinutes).toBe(480);
    expect(checkInAndOut.checkOut.body.data.status).toBe('PRESENT');

    const overrideDate = futureWeekdays(12).pop();
    const manual = await as(testUsers.hr).post('/api/attendance/manual').send({
      employeeId: testUsers.employee2.id,
      date: overrideDate,
      status: 'PRESENT',
      note: 'HR override',
    });
    expect(manual.status).toBe(200);
    expect(manual.body.data.note).toBe('HR override');
    expect((await as(testUsers.hr).get(`/api/attendance?date=${overrideDate}`)).status).toBe(200);
    expect((await as(testUsers.hr).get(`/api/attendance/summary?date=${overrideDate}`)).status).toBe(200);
    const exportResponse = await as(testUsers.hr).get(`/api/attendance/export?date=${overrideDate}`);
    expect(exportResponse.status).toBe(200);
    expect(exportResponse.headers['content-type']).toContain('text/csv');
    expect((await as(testUsers.hr).delete(`/api/attendance/${manual.body.data.id}`)).status).toBe(200);

    const absentDate = futureWeekdays(16).pop();
    const first = await as(testUsers.hr).post('/api/attendance/jobs/mark-absent').send({ date: absentDate });
    const second = await as(testUsers.hr).post('/api/attendance/jobs/mark-absent').send({ date: absentDate });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await prisma.attendance.count({
      where: { date: new Date(`${absentDate}T00:00:00Z`), status: 'ABSENT' },
    })).toBe(3);
  });

  test('employee cannot exceed leave balance; approved leave updates attendance and cancellation restores balance', async () => {
    const [startDate, endDate] = futureWeekdays(2);
    await prisma.leaveBalance.updateMany({
      where: { userId: testUsers.employee.id, type: 'PAID', year: new Date().getFullYear() },
      data: { allocated: 1 },
    });
    const tooMuch = await as(testUsers.employee).post('/api/leave').send({
      leaveType: 'PAID',
      startDate,
      endDate,
      remarks: 'Long break',
    });
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.message).toMatch(/balance|remaining/i);

    await prisma.leaveBalance.updateMany({
      where: { userId: testUsers.employee.id, type: 'PAID', year: new Date().getFullYear() },
      data: { allocated: 10 },
    });
    const applied = await as(testUsers.employee).post('/api/leave').send({
      leaveType: 'PAID',
      startDate,
      endDate,
      remarks: 'Personal leave',
    });
    expect(applied.status).toBe(201);
    expect(applied.body.data.days).toBe(2);
    const leaveId = applied.body.data.id;
    expect((await as(testUsers.employee).post('/api/leave').send({
      leaveType: 'PAID',
      startDate,
      endDate,
      remarks: 'Overlapping request',
    })).status).toBe(409);

    const approve = await as(testUsers.hr).patch(`/api/leave/${leaveId}/approve`).send({ adminComment: 'Approved' });
    expect(approve.status).toBe(200);
    expect(await prisma.attendance.count({
      where: {
        employeeId: testUsers.employee.id,
        date: { gte: new Date(`${startDate}T00:00:00Z`), lte: new Date(`${endDate}T00:00:00Z`) },
        status: 'LEAVE',
      },
    })).toBe(2);
    expect(await prisma.notification.count({
      where: { userId: testUsers.employee.id, type: { contains: 'LEAVE' } },
    })).toBeGreaterThan(0);

    const balance = await prisma.leaveBalance.findFirst({
      where: { userId: testUsers.employee.id, type: 'PAID' },
    });
    expect(balance.used).toBe(2);
    expect((await as(testUsers.employee).post(`/api/leave/${leaveId}/cancel`)).status).toBe(200);
    const restored = await prisma.leaveBalance.findFirst({
      where: { userId: testUsers.employee.id, type: 'PAID' },
    });
    expect(restored.used).toBe(0);
  });

  test('HR must provide a rejection comment', async () => {
    const [date] = futureWeekdays(3);
    const applied = await as(testUsers.employee2).post('/api/leave').send({
      leaveType: 'SICK',
      startDate: date,
      endDate: date,
      remarks: 'Medical appointment',
    });
    expect(applied.status).toBe(201);
    expect((await as(testUsers.hr).patch(`/api/leave/${applied.body.data.id}/reject`).send({})).status).toBe(400);
    expect((await as(testUsers.hr).patch(`/api/leave/${applied.body.data.id}/reject`).send({ adminComment: 'Staffing conflict' })).status).toBe(200);
  });

  test('dashboard employee and HR endpoints return stable payload shapes', async () => {
    const employeeResponse = await as(testUsers.employee).get('/api/dashboard/employee');
    expect(employeeResponse.status).toBe(200);
    expect(employeeResponse.body.data).toEqual(expect.objectContaining({
      today: expect.any(Object),
      monthAttendance: expect.any(Object),
      leaveBalances: expect.any(Object),
    }));

    const adminResponse = await as(testUsers.hr).get('/api/dashboard/admin');
    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body.data).toEqual(expect.objectContaining({
      headcount: expect.any(Object),
      todayAttendance: expect.any(Object),
      pendingLeaves: expect.any(Object),
      departmentDistribution: expect.any(Array),
      attendanceTrend: expect.any(Array),
      payrollSnapshot: expect.any(Object),
    }));
  });
});

describe('leave and payroll workflows', () => {
  test('leave working-day count excludes weekends and the seeded holiday', async () => {
    const start = new Date(`${testUsers.holidayDate}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 2);
    let expectedWorkingDays = 0;
    for (let date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
      if (![0, 6].includes(date.getUTCDay())) expectedWorkingDays += 1;
    }
    expectedWorkingDays -= 1;

    const applied = await as(testUsers.employee).post('/api/leave').send({
      leaveType: 'PAID',
      startDate: testUsers.holidayDate,
      endDate: end.toISOString().slice(0, 10),
      remarks: 'Leave around the company holiday',
    });
    expect(applied.status).toBe(201);
    expect(applied.body.data.days).toBe(expectedWorkingDays);
    expect((await as(testUsers.employee).get('/api/leave/me')).status).toBe(200);
    expect((await as(testUsers.employee).get('/api/leave/balance')).status).toBe(200);
    expect((await as(testUsers.employee).get('/api/leave/holidays')).status).toBe(200);
    expect((await as(testUsers.hr).get('/api/leave/calendar?month=2026-12')).status).toBe(200);
  });

  test('leave apply, overlap, balance, approval, notifications, reject comment, and cancel restore', async () => {
    const weekdays = futureWeekdays(3);
    const [start, end] = [weekdays[0], weekdays[2]];
    const body = { leaveType: 'PAID', startDate: start, endDate: end, remarks: 'Personal' };
    const applied = await as(testUsers.employee).post('/api/leave').send(body);
    expect(applied.status).toBe(201);
    expect(applied.body.data.days).toBe(3);
    const id = applied.body.data.id;
    expect((await as(testUsers.employee).post('/api/leave').send(body)).status).toBe(409);
    const approve = await as(testUsers.hr).patch(`/api/leave/${id}/approve`).send({ adminComment: 'Approved' });
    expect(approve.status).toBe(200);
    expect(await prisma.notification.count({ where: { userId: testUsers.employee.id, type: { contains: 'LEAVE' } } })).toBeGreaterThan(0);
    const balance = await prisma.leaveBalance.findFirst({ where: { userId: testUsers.employee.id, type: 'PAID' } });
    expect(balance.used).toBeGreaterThan(0);
    const cancel = await as(testUsers.employee).post(`/api/leave/${id}/cancel`);
    expect(cancel.status).toBe(200);
    const restored = await prisma.leaveBalance.findFirst({ where: { userId: testUsers.employee.id, type: 'PAID' } });
    expect(restored.used).toBe(0);

    const [secondDate] = futureWeekdays(5);
    const second = await as(testUsers.employee2).post('/api/leave').send({
      leaveType: 'PAID',
      startDate: secondDate,
      endDate: secondDate,
      remarks: 'Personal',
    });
    expect(second.status).toBe(201);
    expect((await as(testUsers.hr).patch(`/api/leave/${second.body.data.id}/reject`).send({})).status).toBe(400);
    expect((await as(testUsers.hr).patch(`/api/leave/${second.body.data.id}/reject`).send({ adminComment: 'Staffing conflict' })).status).toBe(200);
  });

  test('payroll fixed LOP fixture, finalized payslip immutability, and PDF content type', async () => {
    const year = new Date().getFullYear(), month = new Date().getMonth() + 1;
    const salaryRows = await as(testUsers.hr).get('/api/payroll?search=Evan&page=1&limit=1');
    expect(salaryRows.status).toBe(200);
    expect(salaryRows.body.data).toHaveLength(1);
    const salaryUpdate = await as(testUsers.hr).put(`/api/payroll/${testUsers.employee.id}`).send({
      basicSalary: 60000,
      allowances: 5000,
      deductions: 2000,
    });
    expect(salaryUpdate.status).toBe(200);
    const generated = await as(testUsers.hr).post('/api/payroll/generate').send({ year, month });
    expect(generated.status).toBe(201);
    const slips = generated.body.data.payslips;
    expect(slips.length).toBeGreaterThan(0);
    const slip = await prisma.payslip.findFirst({ where: { userId: testUsers.employee.id, year, month } });

    expect((await as(testUsers.employee).get('/api/payroll/me')).status).toBe(200);
    expect((await as(testUsers.employee).get('/api/payroll/me/payslips')).status).toBe(200);
    expect((await as(testUsers.hr).get(`/api/payroll/payslips?month=${month}&year=${year}`)).status).toBe(200);
    expect((await as(testUsers.hr).get(`/api/payroll/summary?month=${month}&year=${year}`)).status).toBe(200);
    expect((await as(testUsers.employee).get(`/api/payroll/payslips/${slip.id}`)).status).toBe(403);
    const finalized = await as(testUsers.hr).patch('/api/payroll/payslips/bulk/finalize').send({ month, year });
    expect(finalized.status).toBe(200);
    expect((await as(testUsers.hr).patch(`/api/payroll/payslips/${slip.id}/finalize`).send({})).status).toBe(409);
    expect((await as(testUsers.employee).get(`/api/payroll/payslips/${slip.id}`)).status).toBe(200);
    expect((await as(testUsers.employee2).get(`/api/payroll/payslips/${slip.id}`)).status).toBe(403);
    expect((await as(testUsers.hr).patch('/api/payroll/payslips/bulk/pay').send({ month, year })).status).toBe(200);
    expect((await as(testUsers.hr).patch(`/api/payroll/payslips/${slip.id}/pay`).send({})).status).toBe(409);
    const pdf = await as(testUsers.employee).get(`/api/payroll/payslips/${slip.id}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
  });
});

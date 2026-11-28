const dates = require('../src/utils/dateTimezone');
const {
  calculatePayroll,
  computeMonthlyPayslipsData,
} = require('../src/services/payrollService');

describe('timezone and date helpers', () => {
  test('parses and formats date-only values without timezone drift', () => {
    const value = dates.parseDateOnlyString('2026-11-28');
    expect(dates.formatDateOnly(value)).toBe('2026-11-28');
  });
  test('identifies weekends and converts Kolkata wall time to UTC', () => {
    expect(dates.isWeekendDateOnly(new Date('2026-11-28T00:00:00Z'))).toBe(true);
    expect(dates.localDateTimeToUtc('2026-11-30', '09:30', 'Asia/Kolkata').toISOString())
      .toBe('2026-11-30T04:00:00.000Z');
  });
  test('returns month bounds and rejects malformed date keys', () => {
    expect(dates.getMonthBounds('2026-11', 'UTC').start.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(dates.parseDateOnlyString('2026-02-31')).toBeNull();
  });
});

describe('pure payroll calculator', () => {
  test('calculates fixed fixture LOP and clamps net salary at zero', () => {
    expect(calculatePayroll({ workingDays: 20, paidDays: 18, basicSalary: 60000, allowances: 5000, deductions: 2000 }))
      .toEqual({ paidDays: 18, lopDays: 2, basicSalary: 60000, allowances: 5000, deductions: 2000, lopDeduction: 6500, grossSalary: 65000, netSalary: 56500 });
    expect(calculatePayroll({ workingDays: 0, paidDays: 0, basicSalary: 100, deductions: 200 }).netSalary).toBe(0);
  });

  test('computes a fixed monthly LOP payslip from attendance records', async () => {
    const workingDates = [];
    for (let day = 1; day <= 30; day += 1) {
      const date = new Date(Date.UTC(2025, 10, day));
      if (![0, 6].includes(date.getUTCDay())) {
        workingDates.push(date.toISOString().slice(0, 10));
      }
    }

    const db = {
      holiday: { findMany: jest.fn().mockResolvedValue([]) },
      user: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'employee-1',
          firstName: 'Evan',
          lastName: 'Test',
          profile: { basicSalary: 60000, allowances: 5000, deductions: 2000 },
        }]),
      },
      attendance: {
        findMany: jest.fn().mockResolvedValue(workingDates.map((date, index) => ({
          employeeId: 'employee-1',
          date: new Date(`${date}T00:00:00.000Z`),
          status: index < 18 ? 'PRESENT' : 'ABSENT',
          note: null,
        }))),
      },
      leaveRequest: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const result = await computeMonthlyPayslipsData({ month: 11, year: 2025, db });
    expect(result.workingDays).toBe(20);
    expect(result.computed[0]).toMatchObject({
      paidDays: 18,
      lopDays: 2,
      lopDeduction: 6500,
      grossSalary: 65000,
      netSalary: 56500,
    });
  });
});

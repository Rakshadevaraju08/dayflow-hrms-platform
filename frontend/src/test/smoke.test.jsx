import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { server } from './setup';
import { Login } from '../pages/auth/Login';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { AuthContext } from '../context/authContextValue';
import { Leave } from '../pages/employee/Leave';
import { Attendance } from '../pages/employee/Attendance';
import { AdminLeave } from '../pages/admin/Leave';
import { Employees } from '../pages/admin/Employees';
import { authService } from '../services/authService';

vi.mock('../hooks/useToast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

const api = 'http://localhost:5000/api';
const employee = { id: 'emp1', firstName: 'Evan', lastName: 'Test', role: 'EMPLOYEE' };
const context = (user, overrides = {}) => ({
  user,
  loading: false,
  isAuthenticated: Boolean(user),
  manualLogout: false,
  clearManualLogout: vi.fn(),
  login: vi.fn(),
  ...overrides,
});
const renderIn = (ui, value = context(employee), route = '/') =>
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
const loadLeavePage = () => server.use(
  http.get(`${api}/leave/me`, () => HttpResponse.json({ data: [] })),
  http.get(`${api}/leave/balance`, () => HttpResponse.json({
    data: {
      year: new Date().getFullYear(),
      PAID: { allocated: 10, used: 0, remaining: 10 },
      SICK: { allocated: 10, used: 0, remaining: 10 },
    },
  })),
  http.get(`${api}/leave/holidays`, () => HttpResponse.json({ data: [] }))
);
const nextWeekday = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  while ([0, 6].includes(date.getDay())) date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authentication and role access', () => {
  it('logs in with valid credentials and shows invalid credentials from the API', async () => {
    let submittedCredentials;
    server.use(http.post(`${api}/auth/login`, async ({ request }) => {
      submittedCredentials = await request.json();
      if (submittedCredentials.password !== 'correct') {
        return HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 });
      }
      return HttpResponse.json({ data: { token: 'signed', user: employee } });
    }));

    const login = async (credentials) => (await authService.login(credentials)).data.user;
    const value = context(null, { login });
    const user = userEvent.setup();
    const { unmount } = renderIn(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<p>Employee home</p>} />
      </Routes>,
      value,
      '/login'
    );

    await user.type(screen.getByLabelText(/email address/i), 'e@test.dayflow');
    await user.type(screen.getByLabelText('Password'), 'correct');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Employee home')).toBeInTheDocument();
    expect(submittedCredentials).toEqual({ email: 'e@test.dayflow', password: 'correct' });

    unmount();
    renderIn(
      <Login />,
      context(null, { login })
    );
    await user.type(screen.getByLabelText(/email address/i), 'e@test.dayflow');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid credentials/i);
  });

  it('redirects unauthenticated users and sends employees away from HR-only routes', async () => {
    const routes = (
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={['HR']} />}>
          <Route path="/admin" element={<p>HR screen</p>} />
        </Route>
        <Route path="/private" element={<ProtectedRoute />}>
          <Route index element={<p>Private screen</p>} />
        </Route>
        <Route path="/login" element={<p>Login screen</p>} />
        <Route path="/forbidden" element={<p>Forbidden screen</p>} />
      </Routes>
    );

    const { unmount } = renderIn(routes, context(employee), '/admin');
    expect(await screen.findByText('Forbidden screen')).toBeInTheDocument();
    unmount();

    const { unmount: unmountPrivate } = renderIn(routes, context(null), '/private');
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    unmountPrivate();

    renderIn(routes, context({ ...employee, role: 'HR' }), '/admin');
    expect(await screen.findByText('HR screen')).toBeInTheDocument();
  });
});

describe('employee and HR workflows', () => {
  it('validates leave fields and submits a valid request through the mocked API', async () => {
    loadLeavePage();
    let submittedLeave;
    server.use(http.post(`${api}/leave`, async ({ request }) => {
      submittedLeave = await request.json();
      return HttpResponse.json({ data: { id: 'leave-1' } }, { status: 201 });
    }));

    renderIn(<Leave />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /apply for leave/i }));
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    expect(await screen.findByText('Start date is required')).toBeInTheDocument();
    expect(submittedLeave).toBeUndefined();

    const date = nextWeekday();
    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: date } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: date } });
    await user.type(screen.getByLabelText('Remarks'), 'Family appointment');
    await user.click(screen.getByRole('button', { name: /submit request/i }));

    await waitFor(() => expect(submittedLeave).toEqual({
      leaveType: 'PAID',
      startDate: date,
      endDate: date,
      remarks: 'Family appointment',
    }));
  });

  it('updates attendance actions after check-in and check-out', async () => {
    let record = null;
    server.use(
      http.get(`${api}/attendance/today`, () => HttpResponse.json({
        data: {
          date: new Date().toISOString().slice(0, 10),
          serverTime: new Date().toISOString(),
          isWeekend: false,
          holiday: null,
          onLeave: false,
          record,
        },
      })),
      http.get(`${api}/attendance/me`, () => HttpResponse.json({
        data: {
          records: [],
          summary: { present: 0, halfDay: 0, absent: 0, leave: 0, late: 0, totalWorkMinutes: 0, avgWorkMinutes: 0 },
          calendar: [],
        },
      })),
      http.post(`${api}/attendance/check-in`, () => {
        record = { checkIn: new Date().toISOString(), checkOut: null, status: 'PRESENT' };
        return HttpResponse.json({ data: record }, { status: 201 });
      }),
      http.post(`${api}/attendance/check-out`, () => {
        record = { ...record, checkOut: new Date().toISOString(), status: 'PRESENT', workMinutes: 480 };
        return HttpResponse.json({ data: record });
      })
    );

    renderIn(<Attendance />);
    const user = userEvent.setup();
    const checkIn = await screen.findByRole('button', { name: /check in now/i });
    expect(checkIn).toBeEnabled();
    await user.click(checkIn);
    await user.click(await screen.findByRole('button', { name: /check out/i }));
    expect(await screen.findByRole('button', { name: /checked out \(present\)/i })).toBeDisabled();
  });

  it('completes HR leave approval and rejection flows with a required rejection comment', async () => {
    const requests = [
      {
        id: 'leave-approve',
        leaveType: 'PAID',
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        days: 1,
        status: 'PENDING',
        employee: { firstName: 'Evan', lastName: 'Test', profile: { employeeId: 'DF-1' } },
      },
      {
        id: 'leave-reject',
        leaveType: 'SICK',
        startDate: '2026-12-02',
        endDate: '2026-12-02',
        days: 1,
        status: 'PENDING',
        employee: { firstName: 'Emery', lastName: 'Test', profile: { employeeId: 'DF-2' } },
      },
    ];
    let rejectedComment;
    server.use(
      http.get(`${api}/leave`, () => HttpResponse.json({
        data: requests,
        meta: { total: requests.length, page: 1, limit: 10, totalPages: 1 },
      })),
      http.get(`${api}/leave/summary`, () => HttpResponse.json({
        data: { total: 2, pending: 2, approved: 0, rejected: 0, cancelled: 0, onLeaveToday: 0 },
      })),
      http.get(`${api}/employees/stats`, () => HttpResponse.json({ data: { byDepartment: [] } })),
      http.patch(`${api}/leave/leave-approve/approve`, () => {
        requests[0].status = 'APPROVED';
        return HttpResponse.json({ data: requests[0] });
      }),
      http.patch(`${api}/leave/leave-reject/reject`, async ({ request }) => {
        rejectedComment = (await request.json()).adminComment;
        requests[1].status = 'REJECTED';
        return HttpResponse.json({ data: requests[1] });
      })
    );

    renderIn(<AdminLeave />, context({ id: 'hr1', role: 'HR', firstName: 'Harper' }));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /approve leave for evan test/i }));
    await user.click(screen.getByRole('button', { name: /approve request/i }));
    await waitFor(() => expect(requests[0].status).toBe('APPROVED'));

    await user.click(await screen.findByRole('button', { name: /reject leave for emery test/i }));
    const reject = screen.getByRole('button', { name: /reject request/i });
    expect(reject).toBeDisabled();
    await user.type(screen.getByLabelText(/hr comment/i), 'Insufficient team coverage');
    await user.click(reject);
    await waitFor(() => expect(rejectedComment).toBe('Insufficient team coverage'));
    expect(requests[1].status).toBe('REJECTED');
  });

  it('searches and filters the HR employee directory through the mocked API', async () => {
    const queries = [];
    const employeeRow = {
      user: { id: 'emp1', firstName: 'Evan', lastName: 'Test', email: 'evan@test.dayflow', role: 'EMPLOYEE', isActive: true },
      employeeId: 'DF-1',
      department: 'Engineering',
      designation: 'Engineer',
      employmentType: 'Full-time',
      joiningDate: '2024-01-01',
    };
    server.use(
      http.get(`${api}/employees/stats`, () => HttpResponse.json({
        data: { total: 1, active: 1, byDepartment: [{ department: 'Engineering' }] },
      })),
      http.get(`${api}/employees`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        queries.push({ search: query.get('search'), department: query.get('department') });
        return HttpResponse.json({
          data: [employeeRow],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        });
      })
    );

    renderIn(<Employees />, context({ id: 'hr1', role: 'HR' }));
    const user = userEvent.setup();
    expect(await screen.findByText('Evan Test')).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: /search name, email, or id/i }), 'Evan');
    await waitFor(() => expect(queries.some((query) => query.search === 'Evan')).toBe(true));

    await user.selectOptions(screen.getByRole('combobox', { name: /filter by department/i }), 'Engineering');
    await waitFor(() => expect(queries.some(
      (query) => query.search === 'Evan' && query.department === 'Engineering'
    )).toBe(true));
  });
});

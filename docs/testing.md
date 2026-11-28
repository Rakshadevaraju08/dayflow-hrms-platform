# Testing Dayflow

## Setup

1. Install dependencies from the repository root:

   ```sh
   npm run install:all
   ```

2. Copy `backend/.env.example` to `backend/.env` and set the PostgreSQL
   connection values and `JWT_SECRET`. Keep `DATABASE_URL` pointed at your
   development database and set `DATABASE_URL_TEST` to a separate disposable
   database on the same PostgreSQL server. The test database name must end in
   `_test`; for example:

   ```dotenv
   DATABASE_URL=postgresql://postgres:password@localhost:5432/dayflow_hrms?schema=public
   DATABASE_URL_TEST=postgresql://postgres:password@localhost:5432/dayflow_hrms_test?schema=public
   ```

   Jest verifies that the two URLs refer to different databases, creates the
   test database when needed, applies Prisma migrations, and seeds its fixtures.
   The configured PostgreSQL user needs `CREATEDB` for automatic creation; if it
   does not have that permission, create the disposable database manually first.
   Tests truncate and reseed tables in this database, so never point
   `DATABASE_URL_TEST` at data you need to keep.

3. If the frontend uses a non-default backend URL, set `VITE_API_URL` in
   `frontend/.env`. Frontend component tests use MSW and do not require a running
   API server. In development, the backend accepts `localhost` and
   `127.0.0.1` frontend origins on any port so Vite fallback ports work. In
   production, configure the exact frontend origin(s) with `FRONTEND_URL`.

## Automated tests

From the repository root:

```sh
npm test
npm run test:watch
npm run test:coverage
```

`npm test` runs the backend Jest/Supertest suite followed by the frontend
Vitest/React Testing Library suite. The backend tests use the isolated
`DATABASE_URL_TEST`, reset their fixtures between tests, and mock outbound email
and PDF streaming. Frontend API calls are mocked with MSW.

Coverage reports are produced by `npm run test:coverage`:

- Backend: `backend/coverage/`
- Frontend: `frontend/coverage/`

The backend enforces at least 70% aggregate line coverage for its collected
services and controllers. The frontend reports coverage without a minimum
threshold.

To run one side directly:

```sh
npm --prefix backend test
npm --prefix backend run test:coverage
npm --prefix frontend test
npm --prefix frontend run test:coverage
```

## Manual QA checklist

The backend test fixtures create the following accounts (password for each:
`TestPass@123`):

| Role | Email |
| --- | --- |
| HR | `hr@test.dayflow` |
| Employee | `employee@test.dayflow` |
| Employee | `employee2@test.dayflow` |

These accounts are seeded in `DATABASE_URL_TEST`. For manual QA, you can
temporarily point the local backend's `DATABASE_URL` at that disposable database
while no test suite is running. It is reset between tests, so never store data
you need to keep there.

### Employee

- [ ] Sign in and confirm the employee dashboard and profile load.
- [ ] Check in, confirm a duplicate check-in is blocked, then check out and
  verify the attendance status and worked hours.
- [ ] Apply for paid or sick leave; verify required-field, working-day, and
  balance validation. Cancel a pending request and confirm it disappears from
  the active request list.
- [ ] Open the payslip list and download an available payslip PDF.
- [ ] Open notifications and confirm leave-decision notifications are visible.
- [ ] Confirm HR-only navigation and API actions are unavailable.

### HR

- [ ] Sign in and confirm the HR dashboard totals and charts load.
- [ ] Search and filter the employee directory; create, update, and deactivate
  a test employee.
- [ ] Review attendance, apply a manual attendance override, and confirm an
  employee cannot change their own salary.
- [ ] Approve a pending leave request and confirm the employee receives a
  notification and the leave balance/attendance are updated.
- [ ] Reject a pending leave request with a comment; verify an empty comment is
  rejected.
- [ ] Generate a payroll run, inspect a payslip, finalize it, and verify a
  finalized payslip cannot be edited.
- [ ] Review attendance, leave, and payroll reports.

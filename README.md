# Dayflow – Human Resource Management System

A secure, role-based HRMS for employee management, attendance, leave, payroll and HR approval workflows.

## Features

**Employee**
- Secure login, email verification, forgot / reset password
- Personal profile with avatar and document uploads
- Daily check-in / check-out with monthly attendance calendar
- Apply for, track and cancel leave, with live leave balances
- View salary structure and download monthly payslips (PDF)
- In-app notifications and account settings

**HR / Admin**
- Create, edit and deactivate employees (auto-generated employee IDs)
- Search, filter and paginate the employee directory
- Attendance overview, manual corrections and CSV export
- Leave approval workflow with comments and a team leave calendar
- Salary structure management and monthly payroll runs with LOP calculation
- Dashboards, reports (CSV), announcements and an audit log

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, Axios |
| Backend | Node.js, Express 5, express-validator, JWT, bcryptjs |
| Database | PostgreSQL, Prisma ORM 7 (`@prisma/adapter-pg`) |
| Tooling | Jest + Supertest, Vitest, Docker Compose |

## Architecture

```mermaid
flowchart LR
  A[React SPA] -->|REST + JWT| B[Express API]
  B --> C[Controllers / Services]
  C --> D[Prisma]
  D --> E[(PostgreSQL)]
  C --> F[Mail service]
  C --> G[File storage]
```

## Project Structure

```
dayflow-hrms-platform/
├── backend/
│   ├── prisma/            # schema, migrations, seed.js
│   ├── src/
│   │   ├── config/        # env, prisma client
│   │   ├── controllers/
│   │   ├── middleware/    # auth, roles, validation, errors
│   │   ├── routes/
│   │   ├── services/      # attendance, payroll, mail, ...
│   │   ├── validators/
│   │   └── utils/
│   └── index.js
├── frontend/
│   └── src/
│       ├── components/    # ui, layout, common
│       ├── context/       # AuthContext
│       ├── pages/         # auth, dashboard, employee, admin
│       └── services/      # API clients
├── docs/                  # api, database, architecture, testing
├── docker-compose.yml
└── README.md
```

## Prerequisites

- Node.js 18+ (20 recommended)
- PostgreSQL 14+ (or Docker)

## Quick Start

```bash
# 1. Install everything
npm run install:all

# 2. Configure environment
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# edit backend/.env: set DATABASE_URL and JWT_SECRET

# 3. Create the database schema and load demo data
cd backend
npx prisma generate
npm run db:migrate
npm run db:seed
cd ..

# 4. Run both apps
npm run dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:5000/api
- Health check: http://localhost:5000/api/health

### Run with Docker

```bash
docker compose up --build
```

## Environment Variables

**backend/.env**

| Variable | Description | Example |
|---|---|---|
| `PORT` | API port | `5000` |
| `NODE_ENV` | `development` / `production` | `development` |
| `FRONTEND_URL` | Allowed CORS origin | `http://localhost:5173` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/dayflow?schema=public` |
| `JWT_SECRET` | Secret for signing tokens (required) | long random string |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `APP_TIMEZONE` | Timezone for attendance days | `Asia/Kolkata` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional. If unset, emails are printed to the server console | – |

**frontend/.env**

| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | Backend base URL | `http://localhost:5000/api` |

## Demo Credentials

Created by `npm run db:seed` (15 users, 45 days of attendance, sample leave requests).

| Role | Email | Password |
|---|---|---|
| HR / Admin | `admin@dayflow.com` | `Admin@123` |
| HR | `hr.priya@dayflow.com` | `Admin@123` |
| Employee | `rohan.mehta@dayflow.com` | `Employee@123` |

All other seeded employees (`ananya.iyer`, `vikram.singh`, `sneha.reddy`, `karthik.rao`, `divya.menon`, `arjun.patel`, `meera.kapoor`, `rahul.verma`, `neha.joshi`, `sanjay.kumar`, `pooja.desai`, `aditya.bose` at `@dayflow.com`) use `Employee@123`.

## Scripts

| Command | Where | Purpose |
|---|---|---|
| `npm run dev` | root | Start backend and frontend together |
| `npm run build` | root | Build the frontend |
| `npm run db:migrate` | backend | Apply migrations (dev) |
| `npm run db:deploy` | backend | Apply migrations (production) |
| `npm run db:seed` | backend | Load demo data |
| `npm run db:reset` | backend | Drop, re-migrate (and re-seed) the database |
| `npm run studio` | backend | Open Prisma Studio |
| `npm test` | backend / frontend | Run test suites |
| `npm run lint` | frontend | Lint the code |

## Roles & Access

| Capability | Employee | HR |
|---|---|---|
| Own profile, attendance, leave, payslips | ✅ | ✅ |
| Employee directory (limited fields) | ✅ | ✅ |
| Manage employees, salary, payroll | ❌ | ✅ |
| Approve / reject leave | ❌ | ✅ |
| Organisation-wide attendance and reports | ❌ | ✅ |

Public sign-up always creates an **Employee**. HR accounts are created by the seed or by an existing HR user.

## API Overview

Base URL: `/api`. All responses use `{ success, message, data }`. Protected routes need `Authorization: Bearer <token>`.

| Module | Endpoints |
|---|---|
| Auth | `/auth/signup`, `/auth/login`, `/auth/me`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` |
| Employees | `/employees`, `/employees/me`, `/employees/:userId`, `/employees/stats` |
| Attendance | `/attendance/check-in`, `/attendance/check-out`, `/attendance/today`, `/attendance/me`, `/attendance` |
| Leave | `/leave`, `/leave/me`, `/leave/balance`, `/leave/:id/approve`, `/leave/:id/reject`, `/leave/:id/cancel` |
| Payroll | `/payroll`, `/payroll/me/payslips`, `/payroll/generate`, `/payroll/payslips/:id/pdf` |
| Dashboard & Reports | `/dashboard/employee`, `/dashboard/admin`, `/reports/*` |
| Notifications | `/notifications`, `/notifications/unread-count` |

Full reference: [docs/api.md](docs/api.md)

## Testing

```bash
cd backend && npm test
cd frontend && npm test
```

See [docs/testing.md](docs/testing.md) for the manual QA checklist.

## Troubleshooting

- **`JWT_SECRET` error on startup:** set it in `backend/.env`.
- **"table already exists" during migrate:** run `npm run db:reset` on a development database.
- **CORS error in the browser:** make sure `FRONTEND_URL` matches the URL you open the app on.
- **No emails arriving:** without SMTP settings, verification and reset links are printed in the backend console.


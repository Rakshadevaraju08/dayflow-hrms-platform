# Hackathon Base Project

This is a problem-independent boilerplate ready for rapid development during an 8-hour hackathon. 
Problem-specific features will be added once the hackathon starts and the problem statement is released.

## Technology Stack

- **Frontend**: React, Vite, Tailwind CSS (optional/clean config), Axios/Fetch
- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL, Prisma ORM
- **AI/Python**: Architecture is ready for external API integration (Python/FastAPI will be added if required).

## Folder Structure

```
hackathon-project/
├── frontend/          # React + Vite application
├── backend/           # Node.js + Express API
├── docs/              # Project documentation
├── .env.example       # Example environment variables
├── .gitignore         # Git ignore rules
└── README.md          # Project instructions
```

## Prerequisites

- Node.js (v18+ recommended)
- PostgreSQL (ensure it's running locally or have a remote URL ready)

## Installation Instructions

1. **Clone/Download** the repository (Note: Git is intentionally NOT initialized yet).
2. **Install Backend Dependencies**:
   ```bash
   cd backend
   npm install
   ```
3. **Install Frontend Dependencies**:
   ```bash
   cd frontend
   npm install
   ```

## Environment Variable Setup

1. Copy `.env.example` to `.env` in the root (or in specific backend/frontend folders as needed).
   ```bash
   cp .env.example .env
   ```
2. Update the `DATABASE_URL` with your actual PostgreSQL credentials.
3. Configure `PORT` (default 5000) and `FRONTEND_URL` (default http://localhost:5173).

## Database Configuration (Prisma)

Once PostgreSQL is running and `DATABASE_URL` is configured in `backend/.env`:

```bash
cd backend
npx prisma generate
npm run db:migrate
npm run db:seed
```
*(Run `npm run studio` to view the database UI, or `npm run db:reset` to reset and re-apply migrations).*

## Demo credentials

After running `npm run db:seed` (15 users: 2 HR + 13 employees, 45 days of attendance, and 19 leave requests):

| Role | Email | Password |
| :--- | :--- | :--- |
| HR Director | `admin@dayflow.com` | `Admin@123` |
| HR Manager | `hr.priya@dayflow.com` | `Admin@123` |
| Employee (example) | `rohan.mehta@dayflow.com` | `Employee@123` |

All seeded employee accounts share the password `Employee@123` (e.g., `ananya.iyer@dayflow.com`, `vikram.singh@dayflow.com`, `sneha.reddy@dayflow.com`, `karthik.rao@dayflow.com`, `divya.menon@dayflow.com`, `arjun.patel@dayflow.com`, `meera.kapoor@dayflow.com`, `rahul.verma@dayflow.com`, `neha.joshi@dayflow.com`, `sanjay.kumar@dayflow.com`, `pooja.desai@dayflow.com`, `aditya.bose@dayflow.com`).

> **Note:** `backend/prisma/seed.js` refuses to run when `NODE_ENV=production` unless `SEED_FORCE=true` is set.

## Running the Project

**Start Both Backend & Frontend (from root)**:
```bash
npm run dev
```

**Start Backend**:
```bash
cd backend
npm run dev
```
*(Runs on http://localhost:5000)*

**Start Frontend**:
```bash
cd frontend
npm run dev
```
*(Runs on http://localhost:5173)*

## Health Check Endpoint

To verify the backend is running, visit or call:
`GET http://localhost:5000/api/health`

## Development Workflow

1. Discuss and finalize the schema in `backend/prisma/schema.prisma` after the problem statement is released.
2. Build controllers and routes in the backend.
3. Build components, pages, and API services in the frontend.
4. Integrate and test!

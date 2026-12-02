# A-VENUE V2 — Adamson University Online Venue Reservation System with Descriptive Analytics & Reporting

**A-VENUE V2** is a full-stack campus venue reservation, approval, and descriptive analytics web application built for **Adamson University**. It integrates the **V1** reservation workflow for Recognized Student Organizations (**RSOs**), the Office for Student Affairs (**OSA**), and the Physical Facilities and General Services Office (**PFGSO**) with the **V2** Descriptive Analytics Dashboard, Conflict Detection Calendar, and PDF/CSV Reporting engine.

> **Disclaimer (Mock / Demo Data Only):** This project is designed for development, academic evaluation, and demonstration purposes. Any optional seeded records created via `npm run seed` use **mock/demo data only** and do not represent live institutional records.

---

## Tech Stack

- **Frontend:** React 18 (Vite), Tailwind CSS, Recharts, React Router v6, Lucide Icons
- **Backend:** Node.js (ESM) + Express
- **Database:** Local SQLite (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`) isolated behind a Data Access Layer in `server/db/` for straightforward future migration to PostgreSQL (Supabase)
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs`, HTTP security headers, login IP rate limiting, strict CORS origin allowlisting, and role/permission middleware
- **Reporting & Scheduling:** Server-side PDF (`pdfkit`), CSV export, and recurring report scheduling (`node-cron`)

---

## Folder Structure

```text
avenue/
├── .env.example                 # Root environment template (copy to .env)
├── .gitignore                   # Ignores .env, *.db, server/data/*, dist/, node_modules/
├── package.json                 # Scripts & dependencies (package-lock.json is tracked)
├── vite.config.js               # Vite config using VITE_API_PROXY_TARGET
├── client/
│   └── .env.example             # Frontend public env template (VITE_API_URL)
├── shared/
│   └── constants.js             # Shared roles, statuses, RSO types, permissions & business rules
├── server/
│   ├── .env.example             # Backend environment template
│   ├── config.js                # Loads & validates required env vars (exits if secrets missing)
│   ├── index.js                 # Express server, CORS, security headers, health & cron scheduler
│   ├── db/
│   │   ├── schema.sql           # Declarative SQLite schema & indexes
│   │   ├── connection.js        # DB connection, WAL/FK pragmas, System Admin bootstrap
│   │   └── repository.js        # Data Access Layer (ALL SQL queries live here)
│   ├── middleware/
│   │   ├── auth.js              # JWT verification & RBAC middleware
│   │   └── security.js          # Security headers & login rate limiter
│   ├── routes/                  # Route handlers (zero SQL — calls repository.js)
│   ├── scripts/
│   │   ├── reset-db.js          # Safe DB reset (`npm run db:reset`)
│   │   ├── backup-db.js         # Timestamped DB backup (`npm run db:backup`)
│   │   └── seed.js              # Optional mock/demo seeder (`npm run seed`, never auto-run)
│   └── data/
│       ├── .gitkeep             # Tracks folder while ignoring avenue.db
│       └── backups/.gitkeep     # Tracks backup folder while ignoring backup *.db files
└── src/                         # React + Vite frontend
    ├── api.js                   # Uses import.meta.env.VITE_API_URL
    ├── App.jsx
    ├── components/Layout.jsx
    ├── context/AuthContext.jsx
    └── pages/
```

---

## Prerequisites

- **Node.js:** `v20.0.0` or higher
- **npm:** `v10.0.0` or higher

---

## Setup Steps

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy the template file to `.env` (or `server/.env`) and fill in your real values before starting the backend:
```bash
# macOS / Linux
cp server/.env.example server/.env
cp client/.env.example .env

# Windows PowerShell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example .env
```
> **Important:** The backend validates required secrets (`JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) at startup via `server/config.js` and exits immediately if any are missing. Never commit `.env` files to GitHub.

### 3. Run Backend and Frontend
**Two terminals (recommended):**
```bash
# Terminal 1 — Backend API
npm run server

# Terminal 2 — Vite Frontend
npm run client
```
**Or run both concurrently:**
```bash
npm run dev
```

---

## Environment Variables

| Variable | Location | Required | Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `NODE_ENV` | Backend | No | `development` | Runtime mode (`development` or `production`) |
| `PORT` | Backend | No | `3001` | Express HTTP listening port |
| `CLIENT_ORIGIN` | Backend | No | `http://localhost:5173` | Allowed frontend origin(s) for CORS (comma-separated) |
| `DB_PATH` | Backend | No | `./data/avenue.db` | SQLite database file path (relative to `/server` or absolute) |
| `BACKUP_DIR` | Backend | No | `./data/backups` | Directory where `npm run db:backup` writes snapshots |
| `JWT_SECRET` | Backend | **Yes** | *(none)* | Secret key used to sign JWTs (no fallback default) |
| `JWT_EXPIRY` | Backend | No | `12h` | JWT session lifetime |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | Backend | No | `900000` | Login rate-limit window in milliseconds (15 mins) |
| `LOGIN_RATE_LIMIT_MAX_ATTEMPTS` | Backend | No | `25` | Max login attempts per IP per window |
| `ADMIN_NAME` | Backend | No | `System Administrator` | Display name for initial System Admin account |
| `ADMIN_EMAIL` | Backend | **Yes** | *(none)* | Email for initial System Admin account |
| `ADMIN_PASSWORD` | Backend | **Yes** | *(none)* | Initial password (hashed with bcrypt; `must_change_password` enabled) |
| `VITE_API_URL` | Frontend | No | `""` | Public backend API base URL (leave empty to use Vite dev proxy) |
| `VITE_API_PROXY_TARGET` | Frontend | No | `http://127.0.0.1:3001` | Dev proxy target for `/api` in `vite.config.js` |

---

## Creating the First System Admin & Initial Setup

1. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` (or root `.env`).
2. Start the backend (`npm run server`). If no `System Admin` exists in SQLite, the server automatically creates **only** that System Admin account with `must_change_password = 1`.
3. Sign in at `http://localhost:5173`, update your initial password via the banner prompt, and follow the **First-Login Setup Checklist**:
   1. **Add Campus Venues & Equipment** (*Access Control → Campus Venues / PFGSO Equipment*)
   2. **Register RSOs** (*Access Control → RSOs*)
   3. **Create Staff & Officer Accounts** (*Access Control → Users & Staff*)
4. *(Optional)* To populate mock/demo data for testing, run `npm run seed` manually. It is never executed automatically.

---

## Database Reset & Backup

- **Reset database (prompts for typed `RESET` confirmation):**
  ```bash
  npm run db:reset
  ```
- **Back up database (checkpoints WAL and copies to `BACKUP_DIR/avenue-YYYYMMDD-HHMM.db`):**
  ```bash
  npm run db:backup
  ```

import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import config from './config.js';
import db, { initDatabase, checkpointWal } from './db/connection.js';
import { usersRepo, reportsRepo, auditRepo } from './db/repository.js';
import { securityHeaders } from './middleware/security.js';
import { BUSINESS_RULES, SCHEDULE_FREQUENCIES } from '../shared/constants.js';

import authRoutes from './routes/auth.js';
import analyticsRoutes from './routes/analytics.js';
import reservationsRoutes from './routes/reservations.js';
import reportsRoutes from './routes/reports.js';
import adminRoutes from './routes/admin.js';

const app = express();

// Security headers and strict CORS limited to CLIENT_ORIGIN from environment config
app.use(securityHeaders);
app.use(
  cors({
    origin: config.clientOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: BUSINESS_RULES.JSON_BODY_LIMIT }));

// Initialize SQLite schema and bootstrap ONLY the System Admin account from env
initDatabase();

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/reservations', reservationsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/admin', adminRoutes);

// Health check route (no secrets or file paths leaked)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'A-VENUE V2 Backend',
    environment: config.nodeEnv,
    usersCount: usersRepo.countAll(),
    timestamp: new Date().toISOString(),
  });
});

// Catch-all 404 for unknown API routes in consistent { error: "message" } format
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
});

// Centralized error handler (sanitized — never logs request body/secrets or leaks stack traces in prod)
app.use((err, req, res, _next) => {
  console.error(`[A-VENUE V2 API Error] ${req.method} ${req.originalUrl}: ${err.message}`);
  res.status(err.status || 500).json({
    error:
      config.nodeEnv === 'production'
        ? 'An unexpected internal server error occurred.'
        : err.message || 'An unexpected internal server error occurred.',
  });
});

// ---------------------------------------------------------------------------
// Recurring Report Scheduler (node-cron)
// ---------------------------------------------------------------------------
cron.schedule(BUSINESS_RULES.SCHEDULE_CRON_EXPRESSION, () => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const dueSchedules = reportsRepo.findDueSchedules(todayStr);

    for (const sched of dueSchedules) {
      const reportName = `[Auto-${sched.frequency.toUpperCase()}] ${sched.report_type} (${todayStr})`;
      const filtersJson = JSON.stringify({
        startDate: '',
        endDate: todayStr,
        venueId: 'all',
        rsoType: 'all',
        status: 'all',
      });

      reportsRepo.createAutoPdfReport({
        name: reportName,
        type: sched.report_type,
        createdBy: sched.created_by,
        filtersJson,
      });

      const nextDate = new Date();
      if (sched.frequency === SCHEDULE_FREQUENCIES.WEEKLY) {
        nextDate.setDate(nextDate.getDate() + 7);
      } else {
        nextDate.setMonth(nextDate.getMonth() + 1);
      }
      const nextRunStr = nextDate.toISOString().slice(0, 10);

      reportsRepo.advanceScheduleNextRun(sched.id, nextRunStr);
      auditRepo.log(sched.created_by, `Automated cron job generated scheduled report: "${reportName}"`);
    }
  } catch (err) {
    console.error(`[A-VENUE V2 Cron Error] ${err.message}`);
  }
});

const server = app.listen(config.port, () => {
  console.log(`[A-VENUE V2] Backend listening on port ${config.port} (${config.nodeEnv})`);
});

// Graceful shutdown: flush SQLite WAL frames into avenue.db and close cleanly
function handleShutdown(signal) {
  console.log(`[A-VENUE V2] Received ${signal}. Flushing SQLite WAL and shutting down...`);
  server.close(() => {
    try {
      checkpointWal();
      db.close();
    } catch (err) {
      console.error(`[A-VENUE V2] Error closing database: ${err.message}`);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

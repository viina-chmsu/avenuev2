/**
 * End-to-End Smoke Test — server/scripts/smoke-test.js
 * Run via: npm run test:smoke
 *
 * Spawns the real Express backend against a temporary SQLite test database,
 * exercises the full setup + reservation + approval + conflict + analytics + restart persistence flow,
 * prints PASS or FAIL for every step, and cleans up temporary test files automatically.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avenue-v2-smoke-'));
const tempDbPath = path.join(tempDir, 'smoke-test.db');
const testPort = 3099;
const baseUrl = `http://127.0.0.1:${testPort}`;

// Isolated test-only env vars (never touches your real server/data/avenue.db)
const testAdminEmail = 'smoke.admin@example.edu.ph';
const testAdminPassword = 'SmokeTestAdminPassword123!';
const testJwtSecret = 'smoke-test-only-ephemeral-jwt-secret-key-not-for-prod';

let passed = 0;
let failed = 0;

function record(stepName, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`[PASS] ${stepName}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.error(`[FAIL] ${stepName}${detail ? ` — ${detail}` : ''}`);
  }
}

function startServerProcess() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(projectRoot, 'server', 'index.js')], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(testPort),
        DB_PATH: tempDbPath,
        BACKUP_DIR: path.join(tempDir, 'backups'),
        CLIENT_ORIGIN: 'http://localhost:5173',
        JWT_SECRET: testJwtSecret,
        ADMIN_NAME: 'Smoke Test Admin',
        ADMIN_EMAIL: testAdminEmail,
        ADMIN_PASSWORD: testAdminPassword,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrBuf = '';
    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
    });

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Server failed to start within 8s. stderr: ${stderrBuf}`));
    }, 8000);

    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(`listening on port ${testPort}`)) {
        clearTimeout(timeout);
        resolve(child);
      }
    });

    child.on('exit', (code) => {
      clearTimeout(timeout);
      if (code !== 0 && code !== null) {
        reject(new Error(`Server exited prematurely with code ${code}. stderr: ${stderrBuf}`));
      }
    });
  });
}

function stopServerProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) return resolve();
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
    setTimeout(() => {
      if (!child.killed) child.kill('SIGKILL');
      resolve();
    }, 3000);
  });
}

async function api(method, endpoint, token = null, body = undefined) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let serverProc = null;

try {
  console.log('=== A-VENUE V2 End-to-End Smoke Test ===');
  serverProc = await startServerProcess();

  // Step 1: Health check on fresh DB (only 1 user = System Admin)
  const health = await api('GET', '/api/health');
  record(
    '1. Fresh DB startup & /api/health',
    health.status === 200 && health.data.status === 'ok' && health.data.usersCount === 1,
    `status=${health.status}, usersCount=${health.data.usersCount}`
  );

  // Step 2: Admin login
  const adminLogin = await api('POST', '/api/auth/login', null, {
    email: testAdminEmail,
    password: testAdminPassword,
  });
  const adminToken = adminLogin.data.token;
  record(
    '2. System Admin login & must_change_password flag',
    adminLogin.status === 200 && Boolean(adminToken) && adminLogin.data.user?.must_change_password === true,
    `status=${adminLogin.status}, role=${adminLogin.data.user?.role}`
  );

  // Step 3: Empty dashboard returns zero-data safely (no NaN, approvalRate === null)
  const emptyDash = await api('GET', '/api/analytics/dashboard', adminToken);
  record(
    '3. Empty Analytics Dashboard zero-data safety',
    emptyDash.status === 200 &&
      emptyDash.data.kpis?.totalReservations === 0 &&
      emptyDash.data.kpis?.approvalRate === null,
    `total=${emptyDash.data.kpis?.totalReservations}, approvalRate=${emptyDash.data.kpis?.approvalRate}`
  );

  // Step 4: Create Venue
  const venueRes = await api('POST', '/api/admin/venues', adminToken, {
    name: 'St. Vincent Auditorium',
    capacity: 600,
  });
  const venueId = venueRes.data.id;
  record(
    '4. Admin creates Venue',
    venueRes.status === 201 && Number.isInteger(venueId),
    `venueId=${venueId}`
  );

  // Step 5: Create Equipment
  const eqRes = await api('POST', '/api/admin/equipment', adminToken, {
    name: 'Wireless Microphone Set',
  });
  const eqId = eqRes.data.id;
  record(
    '5. Admin creates Equipment',
    eqRes.status === 201 && Number.isInteger(eqId),
    `equipmentId=${eqId}`
  );

  // Step 6: Create RSO
  const rsoRes = await api('POST', '/api/admin/rsos', adminToken, {
    name: 'Adamson Computer Science Society',
    type: 'academic',
  });
  const rsoId = rsoRes.data.id;
  record(
    '6. Admin creates RSO',
    rsoRes.status === 201 && Number.isInteger(rsoId),
    `rsoId=${rsoId}`
  );

  // Step 7: Create RSO Officer user linked to the RSO
  const officerEmail = 'smoke.officer@example.edu.ph';
  const officerPassword = 'OfficerPass123!';
  const userRes = await api('POST', '/api/admin/users', adminToken, {
    name: 'Smoke Test Officer',
    email: officerEmail,
    password: officerPassword,
    role: 'RSO Officer',
    rsoId,
  });
  record(
    '7. Admin creates RSO Officer linked to RSO',
    userRes.status === 201 && Number.isInteger(userRes.data.id),
    `userId=${userRes.data.id}`
  );

  // Step 8: RSO Officer logs in and is blocked from analytics (RBAC check)
  const officerLogin = await api('POST', '/api/auth/login', null, {
    email: officerEmail,
    password: officerPassword,
  });
  const officerToken = officerLogin.data.token;
  const blockedAnalytics = await api('GET', '/api/analytics/dashboard', officerToken);
  record(
    '8. RSO Officer login & RBAC blocks /api/analytics/dashboard',
    officerLogin.status === 200 && blockedAnalytics.status === 403,
    `analyticsStatus=${blockedAnalytics.status}`
  );

  // Step 9: RSO Officer submits two overlapping reservations
  const futureDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const res1 = await api('POST', '/api/reservations', officerToken, {
    venueId,
    eventTitle: 'Annual General Assembly',
    eventDescription: 'Opening semester assembly for all members.',
    eventDate: futureDate,
    startTime: '09:00',
    endTime: '12:00',
    equipmentItems: [{ equipmentId: eqId, quantity: 3 }],
  });
  const res2 = await api('POST', '/api/reservations', officerToken, {
    venueId,
    eventTitle: 'Overlapping Workshop',
    eventDescription: 'Intentionally overlaps 10:00-13:00 to verify conflict detection.',
    eventDate: futureDate,
    startTime: '10:00',
    endTime: '13:00',
    equipmentItems: [],
  });
  record(
    '9. RSO Officer creates 2 overlapping reservations',
    res1.status === 201 && res2.status === 201,
    `res1=${res1.data.id}, res2=${res2.data.id}`
  );

  // Step 10: Admin approves reservation #1
  const approve1 = await api('PATCH', `/api/reservations/${res1.data.id}/decide`, adminToken, {
    status: 'Approved',
  });
  record(
    '10. Approve first reservation succeeds',
    approve1.status === 200,
    `status=${approve1.status}`
  );

  // Step 11: Approving overlapping reservation #2 is BLOCKED with 409 Conflict
  const approve2 = await api('PATCH', `/api/reservations/${res2.data.id}/decide`, adminToken, {
    status: 'Approved',
  });
  record(
    '11. Conflict detection blocks overlapping approval (409)',
    approve2.status === 409 && String(approve2.data.error || '').includes('Conflict'),
    `status=${approve2.status}`
  );

  // Step 12: Verify data returned by list, analytics dashboard, and venue usage calendar
  const listRes = await api('GET', '/api/reservations', adminToken);
  const dashRes = await api('GET', '/api/analytics/dashboard', adminToken);
  const calRes = await api(
    'GET',
    `/api/analytics/venue-usage?month=${futureDate.slice(0, 7)}`,
    adminToken
  );

  record(
    '12. Reservations list, Analytics Dashboard & Venue Calendar return accurate counts',
    listRes.status === 200 &&
      listRes.data.reservations?.length === 2 &&
      dashRes.status === 200 &&
      dashRes.data.kpis?.totalReservations === 2 &&
      dashRes.data.kpis?.approvedCount === 1 &&
      dashRes.data.kpis?.pendingCount === 1 &&
      dashRes.data.kpis?.approvalRate === 100 &&
      calRes.status === 200 &&
      calRes.data.bookings?.length === 2 &&
      calRes.data.sidePanelStats?.conflictCount === 2,
    `list=${listRes.data.reservations?.length}, dashTotal=${dashRes.data.kpis?.totalReservations}, calConflicts=${calRes.data.sidePanelStats?.conflictCount}`
  );

  // Step 13: Restart the backend server and verify persistence
  await stopServerProcess(serverProc);
  serverProc = await startServerProcess();

  const overviewAfterRestart = await api('GET', '/api/admin/overview', adminToken);
  const listAfterRestart = await api('GET', '/api/reservations', adminToken);
  record(
    '13. Data persists cleanly across full server restart',
    overviewAfterRestart.status === 200 &&
      overviewAfterRestart.data.venues?.length === 1 &&
      overviewAfterRestart.data.equipment?.length === 1 &&
      overviewAfterRestart.data.rsos?.length === 1 &&
      overviewAfterRestart.data.users?.length === 2 &&
      listAfterRestart.data.reservations?.length === 2,
    `venues=${overviewAfterRestart.data.venues?.length}, eq=${overviewAfterRestart.data.equipment?.length}, rsos=${overviewAfterRestart.data.rsos?.length}, reservations=${listAfterRestart.data.reservations?.length}`
  );
} catch (err) {
  record('Unhandled smoke test exception', false, err.message);
} finally {
  await stopServerProcess(serverProc);
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Ignore cleanup race on Windows
  }
}

console.log(`\n=== Smoke Test Summary: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);

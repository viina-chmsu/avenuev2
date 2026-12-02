/**
 * OPTIONAL DEMO DATA SEEDER — server/scripts/seed.js
 * Run manually via `npm run seed` when you want sample/mock data for demos or testing.
 * NEVER executed automatically on server startup.
 *
 * All venues, RSOs, demo accounts, and reservations below are MOCK / DEMO DATA ONLY.
 */

import bcrypt from 'bcryptjs';
import db, { initDatabase } from '../db/connection.js';
import {
  ROLES,
  RSO_TYPES,
  RESERVATION_STATUS,
  BUSINESS_RULES,
} from '../../shared/constants.js';

initDatabase();

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'DemoPass123!';

const DEMO_VENUES = [
  { name: 'Auditorium (Demo)', capacity: 800, is_available: 1 },
  { name: 'Gymnasium (Demo)', capacity: 2500, is_available: 1 },
  { name: 'Conference Room (Demo)', capacity: 60, is_available: 1 },
  { name: 'Covered Court (Demo)', capacity: 1200, is_available: 1 },
  { name: 'Function Hall (Demo)', capacity: 300, is_available: 1 },
];

const DEMO_RSOS = [
  { name: 'Computer Science Society (Demo)', type: RSO_TYPES.ACADEMIC },
  { name: 'Junior Accountants Association (Demo)', type: RSO_TYPES.ACADEMIC },
  { name: 'Student Government Council (Demo)', type: RSO_TYPES.SOCIO_CIVIC },
  { name: 'Red Cross Youth Council (Demo)', type: RSO_TYPES.SOCIO_CIVIC },
  { name: 'Vincentian Youth Movement (Demo)', type: RSO_TYPES.RELIGIOUS },
];

const DEMO_EQUIPMENT = [
  'Wireless Microphone',
  'LCD Projector & Screen',
  'PA Sound System',
  'Monobloc Chairs (Set of 50)',
  'Stage Podium / Lectern',
];

const runDemoSeed = db.transaction(() => {
  const existingVenues = db.prepare('SELECT COUNT(*) AS count FROM venues').get().count;
  if (existingVenues > 0) {
    console.log('[A-VENUE V2] Database already contains venue data. Run `npm run db:reset` first to seed cleanly.');
    return;
  }

  const insertVenue = db.prepare('INSERT INTO venues (name, capacity, is_available) VALUES (?, ?, ?)');
  const venueIds = DEMO_VENUES.map((v) => Number(insertVenue.run(v.name, v.capacity, v.is_available).lastInsertRowid));

  const insertRso = db.prepare('INSERT INTO rsos (name, type, is_active) VALUES (?, ?, 1)');
  const rsoIds = DEMO_RSOS.map((r) => Number(insertRso.run(r.name, r.type).lastInsertRowid));

  const insertEq = db.prepare('INSERT INTO equipment (name, is_active) VALUES (?, 1)');
  DEMO_EQUIPMENT.forEach((name) => insertEq.run(name));

  const demoHash = bcrypt.hashSync(DEMO_PASSWORD, BUSINESS_RULES.BCRYPT_SALT_ROUNDS);
  const insertUser = db.prepare(
    `INSERT OR IGNORE INTO users (name, email, password_hash, role, rso_id, is_active, must_change_password)
     VALUES (?, ?, ?, ?, ?, 1, 0)`
  );

  insertUser.run('Demo RSO Officer', 'demo.rso@example.edu.ph', demoHash, ROLES.RSO_OFFICER, rsoIds[0]);
  const osaInfo = insertUser.run('Demo OSA Staff', 'demo.osa@example.edu.ph', demoHash, ROLES.OSA_STAFF, null);
  insertUser.run('Demo PFGSO Staff', 'demo.pfgso@example.edu.ph', demoHash, ROLES.PFGSO_STAFF, null);
  insertUser.run('Demo University Admin', 'demo.univadmin@example.edu.ph', demoHash, ROLES.UNIVERSITY_ADMIN, null);

  const osaId = Number(osaInfo.lastInsertRowid) || 1;
  const insertRes = db.prepare(`
    INSERT INTO reservations (
      rso_id, venue_id, event_title, event_description, event_date,
      start_time, end_time, status, submitted_at, decided_at, decided_by, denial_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const now = new Date();
  const futureDate = (daysAhead) => new Date(now.getTime() + daysAhead * 86400000).toISOString().slice(0, 10);
  const submittedIso = new Date(now.getTime() - 2 * 86400000).toISOString();
  const decidedIso = new Date(now.getTime() - 1 * 86400000).toISOString();

  insertRes.run(
    rsoIds[0],
    venueIds[0],
    'Demo General Assembly',
    'Sample approved event for testing analytics and calendar.',
    futureDate(5),
    '09:00',
    '12:00',
    RESERVATION_STATUS.APPROVED,
    submittedIso,
    decidedIso,
    osaId,
    null
  );

  insertRes.run(
    rsoIds[1],
    venueIds[0],
    'Demo Leadership Seminar (Conflict Sample)',
    'Sample pending event overlapping with Demo General Assembly to test conflict detection.',
    futureDate(5),
    '10:00',
    '13:00',
    RESERVATION_STATUS.PENDING,
    submittedIso,
    null,
    null,
    null
  );

  insertRes.run(
    rsoIds[2],
    venueIds[1],
    'Demo Campus Wellness Forum',
    'Sample denied event for testing denial rate KPI.',
    futureDate(8),
    '14:00',
    '17:00',
    RESERVATION_STATUS.DENIED,
    submittedIso,
    decidedIso,
    osaId,
    'Scheduled facility maintenance.'
  );

  console.log('[A-VENUE V2] Optional demo data seeded (5 venues, 5 RSOs, 4 demo role accounts, 3 sample reservations).');
});

runDemoSeed();

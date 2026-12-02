import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import config from '../config.js';
import { ROLES, PERMISSIONS, BUSINESS_RULES } from '../../shared/constants.js';

// Ensure parent directory for SQLite file exists automatically
const dbDir = path.dirname(config.dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(config.dbPath);

// SQLite-specific: Enable Write-Ahead Logging (WAL) and foreign key enforcement
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const DEFAULT_ROLE_PERMISSIONS = [
  // RSO Officer
  [ROLES.RSO_OFFICER, PERMISSIONS.CREATE_RESERVATION, 1],
  [ROLES.RSO_OFFICER, PERMISSIONS.VIEW_OWN_RESERVATIONS, 1],
  [ROLES.RSO_OFFICER, PERMISSIONS.REVIEW_RESERVATIONS, 0],
  [ROLES.RSO_OFFICER, PERMISSIONS.VIEW_ANALYTICS, 0],
  [ROLES.RSO_OFFICER, PERMISSIONS.GENERATE_REPORTS, 0],
  [ROLES.RSO_OFFICER, PERMISSIONS.MANAGE_VENUES, 0],
  [ROLES.RSO_OFFICER, PERMISSIONS.MANAGE_USERS, 0],
  // OSA Staff
  [ROLES.OSA_STAFF, PERMISSIONS.CREATE_RESERVATION, 0],
  [ROLES.OSA_STAFF, PERMISSIONS.VIEW_OWN_RESERVATIONS, 1],
  [ROLES.OSA_STAFF, PERMISSIONS.REVIEW_RESERVATIONS, 1],
  [ROLES.OSA_STAFF, PERMISSIONS.VIEW_ANALYTICS, 1],
  [ROLES.OSA_STAFF, PERMISSIONS.GENERATE_REPORTS, 1],
  [ROLES.OSA_STAFF, PERMISSIONS.MANAGE_VENUES, 0],
  [ROLES.OSA_STAFF, PERMISSIONS.MANAGE_USERS, 0],
  // PFGSO Staff
  [ROLES.PFGSO_STAFF, PERMISSIONS.CREATE_RESERVATION, 0],
  [ROLES.PFGSO_STAFF, PERMISSIONS.VIEW_OWN_RESERVATIONS, 1],
  [ROLES.PFGSO_STAFF, PERMISSIONS.REVIEW_RESERVATIONS, 1],
  [ROLES.PFGSO_STAFF, PERMISSIONS.VIEW_ANALYTICS, 1],
  [ROLES.PFGSO_STAFF, PERMISSIONS.GENERATE_REPORTS, 1],
  [ROLES.PFGSO_STAFF, PERMISSIONS.MANAGE_VENUES, 1],
  [ROLES.PFGSO_STAFF, PERMISSIONS.MANAGE_USERS, 0],
  // University Admin
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.CREATE_RESERVATION, 0],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.VIEW_OWN_RESERVATIONS, 0],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.REVIEW_RESERVATIONS, 0],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.VIEW_ANALYTICS, 1],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.GENERATE_REPORTS, 1],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.MANAGE_VENUES, 0],
  [ROLES.UNIVERSITY_ADMIN, PERMISSIONS.MANAGE_USERS, 0],
  // System Admin
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.CREATE_RESERVATION, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.VIEW_OWN_RESERVATIONS, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.REVIEW_RESERVATIONS, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.VIEW_ANALYTICS, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.GENERATE_REPORTS, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.MANAGE_VENUES, 1],
  [ROLES.SYSTEM_ADMIN, PERMISSIONS.MANAGE_USERS, 1],
];

/**
 * Initialize schema, default RBAC permissions, and bootstrap ONLY the System Admin
 * from environment variables with must_change_password enabled.
 * Never seeds demo reservations, RSOs, or placeholder venues automatically.
 */
export function initDatabase() {
  const schemaSql = fs.readFileSync(config.schemaPath, 'utf-8');
  db.exec(schemaSql);

  // SQLite-specific: ensure existing databases created before must_change_password gain the column
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some((c) => c.name === 'must_change_password')) {
    db.exec('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0');
  }

  // Seed default role permissions matrix if empty
  const permCount = db.prepare('SELECT COUNT(*) AS count FROM role_permissions').get();
  if (!permCount || permCount.count === 0) {
    // SQLite-specific: INSERT OR IGNORE (use ON CONFLICT DO NOTHING in PostgreSQL)
    const insertPerm = db.prepare(
      'INSERT OR IGNORE INTO role_permissions (role, permission_key, enabled) VALUES (?, ?, ?)'
    );
    const tx = db.transaction(() => {
      for (const [role, key, enabled] of DEFAULT_ROLE_PERMISSIONS) {
        insertPerm.run(role, key, enabled);
      }
    });
    tx();
  }

  // Bootstrap ONLY the System Admin account if none exists
  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE role = ? LIMIT 1')
    .get(ROLES.SYSTEM_ADMIN);

  if (!existingAdmin) {
    const passwordHash = bcrypt.hashSync(config.admin.password, BUSINESS_RULES.BCRYPT_SALT_ROUNDS);
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, rso_id, is_active, must_change_password)
         VALUES (?, ?, ?, ?, NULL, 1, 1)`
      )
      .run(config.admin.name, config.admin.email, passwordHash, ROLES.SYSTEM_ADMIN);

    const adminId = Number(info.lastInsertRowid); // SQLite-specific: use RETURNING id in PostgreSQL
    db.prepare('INSERT INTO audit_log (user_id, action, timestamp) VALUES (?, ?, ?)').run(
      adminId,
      'Bootstrapped initial System Admin account from environment configuration',
      new Date().toISOString()
    );
  }
}

export function dropAllTables() {
  const tx = db.transaction(() => {
    db.pragma('foreign_keys = OFF'); // SQLite-specific
    db.exec(`
      DROP TABLE IF EXISTS reservation_equipment;
      DROP TABLE IF EXISTS reservations;
      DROP TABLE IF EXISTS reports;
      DROP TABLE IF EXISTS scheduled_reports;
      DROP TABLE IF EXISTS audit_log;
      DROP TABLE IF EXISTS role_permissions;
      DROP TABLE IF EXISTS users;
      DROP TABLE IF EXISTS venues;
      DROP TABLE IF EXISTS equipment;
      DROP TABLE IF EXISTS rsos;
    `);
    db.pragma('foreign_keys = ON'); // SQLite-specific
  });
  tx();
}

export function checkpointWal() {
  // SQLite-specific: flush WAL frames into the main DB file before file-copy backup
  db.pragma('wal_checkpoint(TRUNCATE)');
}

export default db;

-- ============================================================================
-- A-VENUE V2 Database Schema (server/db/schema.sql)
-- Executed automatically on startup with CREATE TABLE IF NOT EXISTS.
-- Note: SQLite-specific syntax is marked inline to simplify future PostgreSQL
-- (Supabase) migration.
-- ============================================================================

CREATE TABLE IF NOT EXISTS rsos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific: use SERIAL / GENERATED ALWAYS AS IDENTITY in PostgreSQL
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('academic', 'socio-civic', 'religious')),
  is_active INTEGER NOT NULL DEFAULT 1  -- SQLite-specific: use BOOLEAN DEFAULT TRUE in PostgreSQL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('RSO Officer', 'OSA Staff', 'PFGSO Staff', 'University Admin', 'System Admin')),
  rso_id INTEGER NULL,
  is_active INTEGER NOT NULL DEFAULT 1,            -- SQLite-specific: BOOLEAN in PostgreSQL
  must_change_password INTEGER NOT NULL DEFAULT 0, -- SQLite-specific: BOOLEAN in PostgreSQL
  FOREIGN KEY (rso_id) REFERENCES rsos(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS venues (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  name TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL CHECK(capacity > 0),
  is_available INTEGER NOT NULL DEFAULT 1 -- SQLite-specific: BOOLEAN in PostgreSQL
);

CREATE TABLE IF NOT EXISTS equipment (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1  -- SQLite-specific: BOOLEAN in PostgreSQL
);

CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  rso_id INTEGER NOT NULL,
  venue_id INTEGER NOT NULL,
  created_by INTEGER NULL,
  event_title TEXT NOT NULL,
  event_description TEXT NOT NULL,
  event_date TEXT NOT NULL,             -- ISO YYYY-MM-DD (use DATE in PostgreSQL)
  start_time TEXT NOT NULL,             -- 24-hour HH:MM (use TIME in PostgreSQL)
  end_time TEXT NOT NULL,               -- 24-hour HH:MM (use TIME in PostgreSQL)
  status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Denied')) DEFAULT 'Pending',
  submitted_at TEXT NOT NULL,           -- ISO-8601 timestamp (use TIMESTAMPTZ in PostgreSQL)
  decided_at TEXT NULL,                 -- ISO-8601 timestamp (use TIMESTAMPTZ in PostgreSQL)
  decided_by INTEGER NULL,
  denial_reason TEXT NULL,
  FOREIGN KEY (rso_id) REFERENCES rsos(id) ON DELETE RESTRICT,
  FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS reservation_equipment (
  reservation_id INTEGER NOT NULL,
  equipment_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0),
  PRIMARY KEY (reservation_id, equipment_id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  generated_by INTEGER NOT NULL,
  generated_at TEXT NOT NULL,
  filters_json TEXT NOT NULL,           -- Use JSONB in PostgreSQL
  format TEXT NOT NULL CHECK(format IN ('PDF', 'CSV')),
  FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scheduled_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  report_type TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly', 'monthly')),
  next_run TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- SQLite-specific
  user_id INTEGER NULL,
  action TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role TEXT NOT NULL,
  permission_key TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,   -- SQLite-specific: BOOLEAN in PostgreSQL
  PRIMARY KEY (role, permission_key)
);

-- Required performance indexes on reservations
CREATE INDEX IF NOT EXISTS idx_reservations_venue_id ON reservations(venue_id);
CREATE INDEX IF NOT EXISTS idx_reservations_event_date ON reservations(event_date);
CREATE INDEX IF NOT EXISTS idx_reservations_status ON reservations(status);
CREATE INDEX IF NOT EXISTS idx_reservations_rso_id ON reservations(rso_id);

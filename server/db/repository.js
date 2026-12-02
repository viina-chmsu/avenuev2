/**
 * Data Access Layer (DAL) — server/db/repository.js
 * ALL SQL queries for A-VENUE V2 live exclusively in this file.
 * Route handlers and middleware call these repository functions and contain NO SQL.
 * SQLite-specific syntax is marked with inline comments to make a future PostgreSQL
 * (Supabase) migration straightforward.
 */

import db from './connection.js';
import {
  ROLES,
  RESERVATION_STATUS,
  BUSINESS_RULES,
  REPORT_FORMATS,
} from '../../shared/constants.js';

// ============================================================================
// Shared Parameterized Filter Helper
// ============================================================================
function buildReservationFilterWhere(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.startDate) {
    conditions.push('res.event_date >= ?');
    params.push(String(filters.startDate));
  }
  if (filters.endDate) {
    conditions.push('res.event_date <= ?');
    params.push(String(filters.endDate));
  }
  if (filters.venueId && filters.venueId !== 'all') {
    conditions.push('res.venue_id = ?');
    params.push(Number(filters.venueId));
  }
  if (filters.rsoType && filters.rsoType !== 'all') {
    conditions.push('rso.type = ?');
    params.push(String(filters.rsoType));
  }
  if (filters.status && filters.status !== 'all') {
    conditions.push('res.status = ?');
    params.push(String(filters.status));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return { whereClause, params };
}

// ============================================================================
// Audit Log Repository
// ============================================================================
export const auditRepo = {
  log(userId, action) {
    db.prepare('INSERT INTO audit_log (user_id, action, timestamp) VALUES (?, ?, ?)').run(
      userId || null,
      action,
      new Date().toISOString()
    );
  },

  listRecent(limit = BUSINESS_RULES.AUDIT_LOG_LIMIT) {
    return db
      .prepare(
        `SELECT a.id, a.action, a.timestamp, u.name AS userName, u.role AS userRole
         FROM audit_log a
         LEFT JOIN users u ON a.user_id = u.id
         ORDER BY a.id DESC
         LIMIT ?`
      )
      .all(limit);
  },
};

// ============================================================================
// Role Permissions Repository
// ============================================================================
export const permissionsRepo = {
  getMapByRole(role) {
    const rows = db
      .prepare('SELECT permission_key, enabled FROM role_permissions WHERE role = ?')
      .all(role);
    const map = {};
    for (const r of rows) {
      map[r.permission_key] = Boolean(r.enabled);
    }
    return map;
  },

  isEnabled(role, permissionKey) {
    const row = db
      .prepare('SELECT enabled FROM role_permissions WHERE role = ? AND permission_key = ?')
      .get(role, permissionKey);
    return Boolean(row && row.enabled);
  },

  listAll() {
    return db
      .prepare('SELECT role, permission_key AS permissionKey, enabled FROM role_permissions')
      .all()
      .map((p) => ({
        ...p,
        enabled: Boolean(p.enabled),
      }));
  },

  upsert(role, permissionKey, enabled) {
    // SQLite-specific: ON CONFLICT ... DO UPDATE with 1/0 boolean integer
    db.prepare(
      `INSERT INTO role_permissions (role, permission_key, enabled)
       VALUES (?, ?, ?)
       ON CONFLICT(role, permission_key) DO UPDATE SET enabled = excluded.enabled`
    ).run(role, permissionKey, enabled ? 1 : 0);
  },
};

// ============================================================================
// Users Repository
// ============================================================================
export const usersRepo = {
  countAll() {
    return db.prepare('SELECT COUNT(*) AS count FROM users').get()?.count || 0;
  },

  countActiveSystemAdmins() {
    return (
      db
        .prepare('SELECT COUNT(*) AS count FROM users WHERE role = ? AND is_active = 1')
        .get(ROLES.SYSTEM_ADMIN)?.count || 0
    );
  },

  findByIdWithRso(id) {
    return db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.rso_id, u.is_active, u.must_change_password,
                r.name AS rso_name, r.type AS rso_type, r.is_active AS rso_active
         FROM users u
         LEFT JOIN rsos r ON u.rso_id = r.id
         WHERE u.id = ?`
      )
      .get(id);
  },

  findByIdRaw(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },

  findByEmailForAuth(email) {
    return db
      .prepare(
        `SELECT u.id, u.name, u.email, u.password_hash, u.role, u.rso_id, u.is_active,
                u.must_change_password, r.name AS rso_name, r.type AS rso_type
         FROM users u
         LEFT JOIN rsos r ON u.rso_id = r.id
         WHERE LOWER(u.email) = LOWER(?)`
      )
      .get(email);
  },

  findIdByEmail(email, excludeUserId = null) {
    if (excludeUserId != null) {
      return db
        .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
        .get(email, excludeUserId);
    }
    return db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
  },

  listAllWithStats() {
    return db
      .prepare(
        `SELECT
          u.id,
          u.name,
          u.email,
          u.role,
          u.rso_id AS rsoId,
          u.is_active AS isActive,
          u.must_change_password AS mustChangePassword,
          r.name AS rsoName,
          r.type AS rsoType,
          (
            SELECT COUNT(*) FROM reservations res
            WHERE res.created_by = u.id
               OR res.decided_by = u.id
               OR (u.rso_id IS NOT NULL AND res.rso_id = u.rso_id)
          ) AS reservationCount
         FROM users u
         LEFT JOIN rsos r ON u.rso_id = r.id
         ORDER BY u.id ASC`
      )
      .all()
      .map((u) => ({
        ...u,
        isActive: Boolean(u.isActive),
        mustChangePassword: Boolean(u.mustChangePassword),
      }));
  },

  create({ name, email, passwordHash, role, rsoId, mustChangePassword = false }) {
    const info = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, rso_id, is_active, must_change_password)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(name, email, passwordHash, role, rsoId, mustChangePassword ? 1 : 0);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  update(id, { name, email, role, rsoId, isActive }) {
    db.prepare(
      'UPDATE users SET name = ?, email = ?, role = ?, rso_id = ?, is_active = ? WHERE id = ?'
    ).run(name, email, role, rsoId, isActive ? 1 : 0, id);
  },

  updateRole(id, role, rsoId) {
    db.prepare('UPDATE users SET role = ?, rso_id = ? WHERE id = ?').run(role, rsoId, id);
  },

  updatePassword(id, passwordHash, mustChangePassword = false) {
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?').run(
      passwordHash,
      mustChangePassword ? 1 : 0,
      id
    );
  },

  countLinkedReservations(userId, rsoId) {
    return (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM reservations
           WHERE created_by = ? OR decided_by = ? OR (rso_id IS NOT NULL AND rso_id = ?)`
        )
        .get(userId, userId, rsoId || -1)?.count || 0
    );
  },

  deleteById(id) {
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  },
};

// ============================================================================
// RSOs Repository
// ============================================================================
export const rsosRepo = {
  listActive() {
    return db
      .prepare('SELECT id, name, type, is_active FROM rsos WHERE is_active = 1 ORDER BY name ASC')
      .all();
  },

  listAllWithStats() {
    return db
      .prepare(
        `SELECT
          r.id,
          r.name,
          r.type,
          r.is_active AS isActive,
          (SELECT COUNT(*) FROM reservations res WHERE res.rso_id = r.id) AS reservationCount
         FROM rsos r
         ORDER BY r.name ASC`
      )
      .all()
      .map((r) => ({
        ...r,
        isActive: Boolean(r.isActive),
      }));
  },

  findById(id) {
    return db.prepare('SELECT * FROM rsos WHERE id = ?').get(id);
  },

  create({ name, type }) {
    const info = db
      .prepare('INSERT INTO rsos (name, type, is_active) VALUES (?, ?, 1)')
      .run(name, type);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  update(id, { name, type, isActive }) {
    db.prepare('UPDATE rsos SET name = ?, type = ?, is_active = ? WHERE id = ?').run(
      name,
      type,
      isActive ? 1 : 0,
      id
    );
  },

  countReservations(id) {
    return db.prepare('SELECT COUNT(*) AS count FROM reservations WHERE rso_id = ?').get(id)?.count || 0;
  },

  deleteById(id) {
    db.prepare('DELETE FROM rsos WHERE id = ?').run(id);
  },
};

// ============================================================================
// Venues Repository
// ============================================================================
export const venuesRepo = {
  listAll() {
    return db
      .prepare('SELECT id, name, capacity, is_available FROM venues ORDER BY name ASC')
      .all();
  },

  listAllWithStats() {
    return db
      .prepare(
        `SELECT
          v.id,
          v.name,
          v.capacity,
          v.is_available AS isAvailable,
          (SELECT COUNT(*) FROM reservations res WHERE res.venue_id = v.id) AS reservationCount
         FROM venues v
         ORDER BY v.name ASC`
      )
      .all()
      .map((v) => ({
        ...v,
        isAvailable: Boolean(v.isAvailable),
      }));
  },

  findById(id) {
    return db.prepare('SELECT * FROM venues WHERE id = ?').get(id);
  },

  create({ name, capacity }) {
    const info = db
      .prepare('INSERT INTO venues (name, capacity, is_available) VALUES (?, ?, 1)')
      .run(name, capacity);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  update(id, { name, capacity, isAvailable }) {
    db.prepare('UPDATE venues SET name = ?, capacity = ?, is_available = ? WHERE id = ?').run(
      name,
      capacity,
      isAvailable ? 1 : 0,
      id
    );
  },

  countReservations(id) {
    return (
      db.prepare('SELECT COUNT(*) AS count FROM reservations WHERE venue_id = ?').get(id)?.count || 0
    );
  },

  deleteById(id) {
    db.prepare('DELETE FROM venues WHERE id = ?').run(id);
  },
};

// ============================================================================
// Equipment Repository
// ============================================================================
export const equipmentRepo = {
  listActive() {
    return db
      .prepare('SELECT id, name, is_active FROM equipment WHERE is_active = 1 ORDER BY name ASC')
      .all();
  },

  listAllWithStats() {
    return db
      .prepare(
        `SELECT
          e.id,
          e.name,
          e.is_active AS isActive,
          (SELECT COUNT(*) FROM reservation_equipment re WHERE re.equipment_id = e.id) AS reservationCount
         FROM equipment e
         ORDER BY e.name ASC`
      )
      .all()
      .map((e) => ({
        ...e,
        isActive: Boolean(e.isActive),
      }));
  },

  findById(id) {
    return db.prepare('SELECT * FROM equipment WHERE id = ?').get(id);
  },

  create({ name }) {
    const info = db.prepare('INSERT INTO equipment (name, is_active) VALUES (?, 1)').run(name);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  update(id, { name, isActive }) {
    db.prepare('UPDATE equipment SET name = ?, is_active = ? WHERE id = ?').run(
      name,
      isActive ? 1 : 0,
      id
    );
  },

  countUsage(id) {
    return (
      db
        .prepare('SELECT COUNT(*) AS count FROM reservation_equipment WHERE equipment_id = ?')
        .get(id)?.count || 0
    );
  },

  deleteById(id) {
    db.prepare('DELETE FROM equipment WHERE id = ?').run(id);
  },
};

// ============================================================================
// Reservations Repository
// ============================================================================
export const reservationsRepo = {
  list({ rsoId, status, venueId, rsoType, limit = BUSINESS_RULES.RESERVATIONS_PAGE_LIMIT }) {
    const conditions = [];
    const params = [];

    if (rsoId) {
      conditions.push('res.rso_id = ?');
      params.push(Number(rsoId));
    }
    if (status && status !== 'all') {
      conditions.push('res.status = ?');
      params.push(String(status));
    }
    if (venueId && venueId !== 'all') {
      conditions.push('res.venue_id = ?');
      params.push(Number(venueId));
    }
    if (rsoType && rsoType !== 'all') {
      conditions.push('rso.type = ?');
      params.push(String(rsoType));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        res.id,
        res.rso_id AS rsoId,
        rso.name AS rsoName,
        rso.type AS rsoType,
        res.venue_id AS venueId,
        v.name AS venueName,
        v.capacity AS venueCapacity,
        v.is_available AS venueAvailable,
        res.event_title AS eventTitle,
        res.event_description AS eventDescription,
        res.event_date AS eventDate,
        res.start_time AS startTime,
        res.end_time AS endTime,
        res.status,
        res.submitted_at AS submittedAt,
        res.decided_at AS decidedAt,
        u.name AS decidedByName,
        res.denial_reason AS denialReason,
        EXISTS (
          SELECT 1
          FROM reservations r2
          WHERE r2.id != res.id
            AND r2.venue_id = res.venue_id
            AND r2.event_date = res.event_date
            AND r2.status = ?
            AND res.start_time < r2.end_time
            AND res.end_time > r2.start_time
        ) AS conflictsWithApproved,
        EXISTS (
          SELECT 1
          FROM reservations r2
          WHERE r2.id != res.id
            AND r2.venue_id = res.venue_id
            AND r2.event_date = res.event_date
            AND r2.status IN (?, ?)
            AND res.start_time < r2.end_time
            AND res.end_time > r2.start_time
        ) AS hasAnyOverlap
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      LEFT JOIN users u ON res.decided_by = u.id
      ${whereClause}
      ORDER BY
        CASE WHEN res.status = ? THEN 0 ELSE 1 END ASC,
        res.event_date DESC,
        res.start_time ASC
      LIMIT ?
    `;

    const allParams = [
      RESERVATION_STATUS.APPROVED,
      RESERVATION_STATUS.APPROVED,
      RESERVATION_STATUS.PENDING,
      ...params,
      RESERVATION_STATUS.PENDING,
      limit,
    ];

    const rows = db.prepare(sql).all(...allParams);
    const eqStmt = db.prepare(`
      SELECT e.id, e.name, re.quantity
      FROM reservation_equipment re
      JOIN equipment e ON re.equipment_id = e.id
      WHERE re.reservation_id = ?
    `);

    return rows.map((r) => ({
      ...r,
      conflictsWithApproved: Boolean(r.conflictsWithApproved),
      hasAnyOverlap: Boolean(r.hasAnyOverlap),
      equipment: eqStmt.all(r.id),
    }));
  },

  findOverlappingActive(venueId, eventDate, startTime, endTime) {
    return db
      .prepare(
        `SELECT id, event_title, start_time, end_time, status
         FROM reservations
         WHERE venue_id = ?
           AND event_date = ?
           AND status IN (?, ?)
           AND ? < end_time
           AND ? > start_time`
      )
      .all(
        venueId,
        eventDate,
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.PENDING,
        startTime,
        endTime
      );
  },

  findConflictingApproved(excludeReservationId, venueId, eventDate, startTime, endTime) {
    return db
      .prepare(
        `SELECT r2.id, r2.event_title, r2.start_time, r2.end_time, rso.name AS rsoName
         FROM reservations r2
         JOIN rsos rso ON r2.rso_id = rso.id
         WHERE r2.id != ?
           AND r2.venue_id = ?
           AND r2.event_date = ?
           AND r2.status = ?
           AND ? < r2.end_time
           AND ? > r2.start_time`
      )
      .get(
        excludeReservationId,
        venueId,
        eventDate,
        RESERVATION_STATUS.APPROVED,
        startTime,
        endTime
      );
  },

  findByIdWithVenue(id) {
    return db
      .prepare(
        `SELECT res.*, v.name AS venueName, v.is_available AS venueAvailable
         FROM reservations res
         JOIN venues v ON res.venue_id = v.id
         WHERE res.id = ?`
      )
      .get(id);
  },

  createWithEquipment({
    rsoId,
    venueId,
    createdBy,
    eventTitle,
    eventDescription,
    eventDate,
    startTime,
    endTime,
    equipmentItems,
    venueName,
  }) {
    const createTx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO reservations (
            rso_id, venue_id, created_by, event_title, event_description, event_date,
            start_time, end_time, status, submitted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          rsoId,
          venueId,
          createdBy,
          eventTitle,
          eventDescription,
          eventDate,
          startTime,
          endTime,
          RESERVATION_STATUS.PENDING,
          new Date().toISOString()
        );

      const newResId = Number(info.lastInsertRowid); // SQLite-specific
      const insertEq = db.prepare(
        'INSERT INTO reservation_equipment (reservation_id, equipment_id, quantity) VALUES (?, ?, ?)'
      );
      for (const item of equipmentItems) {
        if (item.equipmentId && Number(item.quantity) > 0) {
          insertEq.run(newResId, Number(item.equipmentId), Number(item.quantity));
        }
      }

      auditRepo.log(
        createdBy,
        `Submitted reservation request #${newResId} ("${eventTitle}") for ${venueName} on ${eventDate}`
      );
      return newResId;
    });

    return createTx();
  },

  updateDecision(id, { status, decidedBy, denialReason }) {
    db.prepare(
      `UPDATE reservations
       SET status = ?, decided_at = ?, decided_by = ?, denial_reason = ?
       WHERE id = ?`
    ).run(status, new Date().toISOString(), decidedBy, denialReason, id);
  },
};

// ============================================================================
// Analytics Repository (Read-Only Descriptive SQL Queries)
// ============================================================================
export const analyticsRepo = {
  getSetupChecklistCounts() {
    const venuesCount = db.prepare('SELECT COUNT(*) AS count FROM venues').get()?.count || 0;
    const rsosCount =
      db.prepare('SELECT COUNT(*) AS count FROM rsos WHERE is_active = 1').get()?.count || 0;
    const staffCount =
      db
        .prepare('SELECT COUNT(*) AS count FROM users WHERE role != ? AND is_active = 1')
        .get(ROLES.SYSTEM_ADMIN)?.count || 0;
    const reservationsCount =
      db.prepare('SELECT COUNT(*) AS count FROM reservations').get()?.count || 0;

    return {
      venuesCount,
      rsosCount,
      staffCount,
      reservationsCount,
      isComplete: venuesCount > 0 && rsosCount > 0 && staffCount > 0,
    };
  },

  getDashboardAnalytics(filters = {}) {
    const { whereClause, params } = buildReservationFilterWhere(filters);

    // 1. TOTAL RESERVATIONS, APPROVAL RATE & DENIAL RATE
    const kpiSql = `
      SELECT
        COUNT(*) AS totalReservations,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approvedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS deniedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS pendingCount
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${whereClause}
    `;
    const kpiRow =
      db
        .prepare(kpiSql)
        .get(
          RESERVATION_STATUS.APPROVED,
          RESERVATION_STATUS.DENIED,
          RESERVATION_STATUS.PENDING,
          ...params
        ) || {};

    const totalReservations = Number(kpiRow.totalReservations || 0);
    const approvedCount = Number(kpiRow.approvedCount || 0);
    const deniedCount = Number(kpiRow.deniedCount || 0);
    const pendingCount = Number(kpiRow.pendingCount || 0);
    const decidedTotal = approvedCount + deniedCount;

    const approvalRate =
      decidedTotal > 0 ? Number(((approvedCount / decidedTotal) * 100).toFixed(1)) : null;
    const denialRate =
      decidedTotal > 0 ? Number(((deniedCount / decidedTotal) * 100).toFixed(1)) : null;

    // 2. RESERVATIONS PER VENUE & MOST REQUESTED VENUE
    const venueSql = `
      SELECT
        v.id AS venueId,
        v.name AS venueName,
        v.capacity AS capacity,
        COUNT(res.id) AS count,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approved,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS denied,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS pending
      FROM reservations res
      JOIN venues v ON res.venue_id = v.id
      JOIN rsos rso ON res.rso_id = rso.id
      ${whereClause}
      GROUP BY v.id, v.name, v.capacity
      ORDER BY count DESC, v.name ASC
    `;
    const reservationsPerVenue = db
      .prepare(venueSql)
      .all(
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.DENIED,
        RESERVATION_STATUS.PENDING,
        ...params
      );

    const mostRequestedVenue =
      reservationsPerVenue.length > 0 && reservationsPerVenue[0].count > 0
        ? { name: reservationsPerVenue[0].venueName, count: reservationsPerVenue[0].count }
        : { name: 'N/A', count: 0 };

    // 3. MONTHLY BOOKING TREND
    // SQLite-specific: substr(res.event_date, 1, 7) (use to_char(event_date, 'YYYY-MM') in PostgreSQL)
    const monthlySql = `
      SELECT
        substr(res.event_date, 1, 7) AS yearMonth,
        COUNT(*) AS count,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approved,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS denied,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS pending
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${whereClause}
      GROUP BY yearMonth
      ORDER BY yearMonth ASC
    `;
    const monthlyTrend = db
      .prepare(monthlySql)
      .all(
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.DENIED,
        RESERVATION_STATUS.PENDING,
        ...params
      );

    // 4. PEAK BOOKING TIMES HEATMAP (DAY OF WEEK BY START HOUR)
    // SQLite-specific: strftime('%w', ...) and substr(...) (use EXTRACT(DOW FROM ...) in PostgreSQL)
    const heatmapSql = `
      SELECT
        CAST(strftime('%w', res.event_date) AS INTEGER) AS dayOfWeek,
        CAST(substr(res.start_time, 1, 2) AS INTEGER) AS hour,
        COUNT(*) AS count
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${whereClause}
      GROUP BY dayOfWeek, hour
      ORDER BY dayOfWeek ASC, hour ASC
    `;
    const heatmapCells = db.prepare(heatmapSql).all(...params);

    // 5. AVERAGE PROCESSING TIME IN HOURS
    // SQLite-specific: julianday() difference (use EXTRACT(EPOCH FROM (decided_at - submitted_at)) / 3600 in PostgreSQL)
    const procWhere = whereClause
      ? `${whereClause} AND res.decided_at IS NOT NULL`
      : 'WHERE res.decided_at IS NOT NULL';
    const avgProcessingSql = `
      SELECT
        AVG((julianday(res.decided_at) - julianday(res.submitted_at)) * 24.0) AS avgHours
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${procWhere}
    `;
    const procRow = db.prepare(avgProcessingSql).get(...params);
    const avgProcessingHours =
      procRow && procRow.avgHours != null ? Number(procRow.avgHours.toFixed(1)) : null;

    // 6. VENUE UTILIZATION (BOOKED HOURS / AVAILABLE HOURS IN DATE RANGE)
    const dateSpanSql = `
      SELECT MIN(res.event_date) AS minDate, MAX(res.event_date) AS maxDate
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      ${whereClause}
    `;
    const spanRow = db.prepare(dateSpanSql).get(...params) || {};
    const todayIso = new Date().toISOString().slice(0, 10);
    const effectiveStart = filters.startDate || spanRow.minDate || todayIso;
    const effectiveEnd = filters.endDate || spanRow.maxDate || todayIso;

    const startMs = new Date(effectiveStart).getTime();
    const endMs = new Date(effectiveEnd).getTime();
    const totalDaysInRange =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
        : 1;
    const availableHoursPerVenue = Math.max(
      BUSINESS_RULES.OPERATING_HOURS_PER_DAY,
      totalDaysInRange * BUSINESS_RULES.OPERATING_HOURS_PER_DAY
    );

    const utilJoinConditions = ['res.status = ?'];
    const utilParams = [RESERVATION_STATUS.APPROVED];
    if (filters.startDate) {
      utilJoinConditions.push('res.event_date >= ?');
      utilParams.push(String(filters.startDate));
    }
    if (filters.endDate) {
      utilJoinConditions.push('res.event_date <= ?');
      utilParams.push(String(filters.endDate));
    }

    // SQLite-specific: substr(time, 1, 2) hour extraction
    const utilSql = `
      SELECT
        v.id AS venueId,
        v.name AS venueName,
        COALESCE(SUM(
          CAST(substr(res.end_time, 1, 2) AS INTEGER) - CAST(substr(res.start_time, 1, 2) AS INTEGER)
        ), 0) AS bookedHours
      FROM venues v
      LEFT JOIN reservations res
        ON res.venue_id = v.id AND ${utilJoinConditions.join(' AND ')}
      GROUP BY v.id, v.name
      ORDER BY bookedHours DESC, v.name ASC
    `;
    const venueUtilization = db
      .prepare(utilSql)
      .all(...utilParams)
      .map((row) => ({
        venueId: row.venueId,
        venueName: row.venueName,
        bookedHours: Number(row.bookedHours || 0),
        availableHours: availableHoursPerVenue,
        utilizationRate:
          availableHoursPerVenue > 0
            ? Number(
                Math.min(100, (Number(row.bookedHours || 0) / availableHoursPerVenue) * 100).toFixed(
                  1
                )
              )
            : 0,
      }));

    // 7. RSO TYPE BREAKDOWN
    const rsoTypeSql = `
      SELECT rso.type AS rsoType, COUNT(*) AS count
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${whereClause}
      GROUP BY rso.type
      ORDER BY count DESC
    `;
    const rsoTypeBreakdown = db.prepare(rsoTypeSql).all(...params);

    return {
      setupChecklist: analyticsRepo.getSetupChecklistCounts(),
      kpis: {
        totalReservations,
        approvedCount,
        deniedCount,
        pendingCount,
        approvalRate,
        denialRate,
        mostRequestedVenue,
        avgProcessingHours,
      },
      reservationsPerVenue,
      monthlyTrend,
      heatmapCells,
      statusBreakdown: [
        { name: RESERVATION_STATUS.APPROVED, value: approvedCount, color: '#10B981' },
        { name: RESERVATION_STATUS.DENIED, value: deniedCount, color: '#EF4444' },
        { name: RESERVATION_STATUS.PENDING, value: pendingCount, color: '#F59E0B' },
      ],
      venueUtilization,
      rsoTypeBreakdown,
    };
  },

  getVenueUsageCalendar({ month, venueId }) {
    const targetMonth =
      month && /^\d{4}-\d{2}$/.test(String(month))
        ? String(month)
        : new Date().toISOString().slice(0, 7);

    const startDate = `${targetMonth}-01`;
    const [yr, mo] = targetMonth.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const endDate = `${targetMonth}-${String(daysInMonth).padStart(2, '0')}`;

    const hasSpecificVenue = Boolean(venueId && venueId !== 'all');
    const venueFilterSql = hasSpecificVenue ? 'AND res.venue_id = ?' : '';
    const baseParams = hasSpecificVenue
      ? [startDate, endDate, Number(venueId)]
      : [startDate, endDate];

    // Conflict detection: start_a < end_b AND end_a > start_b on same venue and date
    const calendarSql = `
      SELECT
        res.id,
        res.venue_id AS venueId,
        v.name AS venueName,
        v.is_available AS venueAvailable,
        res.rso_id AS rsoId,
        rso.name AS rsoName,
        rso.type AS rsoType,
        res.event_title AS eventTitle,
        res.event_date AS eventDate,
        res.start_time AS startTime,
        res.end_time AS endTime,
        res.status,
        EXISTS (
          SELECT 1
          FROM reservations r2
          WHERE r2.id != res.id
            AND r2.venue_id = res.venue_id
            AND r2.event_date = res.event_date
            AND r2.status IN (?, ?)
            AND res.status IN (?, ?)
            AND res.start_time < r2.end_time
            AND res.end_time > r2.start_time
        ) AS hasConflict
      FROM reservations res
      JOIN venues v ON res.venue_id = v.id
      JOIN rsos rso ON res.rso_id = rso.id
      WHERE res.event_date >= ? AND res.event_date <= ?
        ${venueFilterSql}
      ORDER BY res.event_date ASC, res.start_time ASC
    `;

    const bookings = db
      .prepare(calendarSql)
      .all(
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.PENDING,
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.PENDING,
        ...baseParams
      )
      .map((b) => ({
        ...b,
        hasConflict: Boolean(b.hasConflict),
      }));

    const allVenues = venuesRepo.listAll();
    const availableHoursPerVenue = daysInMonth * BUSINESS_RULES.OPERATING_HOURS_PER_DAY;
    const activeVenuesCount = hasSpecificVenue ? 1 : allVenues.length;
    const totalAvailableHours =
      activeVenuesCount > 0 ? availableHoursPerVenue * activeVenuesCount : 0;

    const bookedHours = bookings
      .filter((b) => b.status === RESERVATION_STATUS.APPROVED)
      .reduce((sum, b) => {
        const s = parseInt(b.startTime.slice(0, 2), 10);
        const e = parseInt(b.endTime.slice(0, 2), 10);
        return sum + Math.max(0, e - s);
      }, 0);

    const utilizationRate =
      totalAvailableHours > 0
        ? Number(Math.min(100, (bookedHours / totalAvailableHours) * 100).toFixed(1))
        : 0;

    const topRsosSql = `
      SELECT
        rso.id,
        rso.name,
        rso.type,
        COUNT(*) AS bookingCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approvedCount
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      WHERE res.event_date >= ? AND res.event_date <= ?
        ${venueFilterSql}
      GROUP BY rso.id, rso.name, rso.type
      ORDER BY bookingCount DESC
      LIMIT ?
    `;
    const topRsos = db
      .prepare(topRsosSql)
      .all(RESERVATION_STATUS.APPROVED, ...baseParams, BUSINESS_RULES.TOP_RSOS_LIMIT);

    const conflictCount = bookings.filter((b) => b.hasConflict).length;

    return {
      month: targetMonth,
      daysInMonth,
      venues: allVenues,
      bookings,
      sidePanelStats: {
        totalBookings: bookings.length,
        approvedBookings: bookings.filter((b) => b.status === RESERVATION_STATUS.APPROVED).length,
        pendingBookings: bookings.filter((b) => b.status === RESERVATION_STATUS.PENDING).length,
        conflictCount,
        bookedHours,
        totalAvailableHours,
        utilizationRate,
        topRsos,
      },
    };
  },
};

// ============================================================================
// Reports & Scheduled Reports Repository
// ============================================================================
export const reportsRepo = {
  listReports() {
    return db
      .prepare(
        `SELECT
          rep.id,
          rep.name,
          rep.type,
          rep.generated_at AS generatedAt,
          rep.filters_json AS filtersJson,
          rep.format,
          u.name AS generatedByName,
          u.role AS generatedByRole
         FROM reports rep
         LEFT JOIN users u ON rep.generated_by = u.id
         ORDER BY rep.generated_at DESC`
      )
      .all();
  },

  listScheduledReports() {
    return db
      .prepare(
        `SELECT
          sr.id,
          sr.report_type AS reportType,
          sr.frequency,
          sr.next_run AS nextRun,
          u.name AS createdByName,
          u.role AS createdByRole
         FROM scheduled_reports sr
         LEFT JOIN users u ON sr.created_by = u.id
         ORDER BY sr.id DESC`
      )
      .all();
  },

  findById(id) {
    return db
      .prepare(
        `SELECT rep.*, u.name AS generatedByName, u.role AS generatedByRole
         FROM reports rep
         LEFT JOIN users u ON rep.generated_by = u.id
         WHERE rep.id = ?`
      )
      .get(id);
  },

  createReport({ name, type, generatedBy, filtersJson, format }) {
    const info = db
      .prepare(
        `INSERT INTO reports (name, type, generated_by, generated_at, filters_json, format)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(name, type, generatedBy, new Date().toISOString(), filtersJson, format);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  createSchedule({ reportType, frequency, nextRun, createdBy }) {
    const info = db
      .prepare(
        `INSERT INTO scheduled_reports (report_type, frequency, next_run, created_by)
         VALUES (?, ?, ?, ?)`
      )
      .run(reportType, frequency, nextRun, createdBy);
    return Number(info.lastInsertRowid); // SQLite-specific
  },

  deleteSchedule(id) {
    db.prepare('DELETE FROM scheduled_reports WHERE id = ?').run(id);
  },

  findDueSchedules(todayIso) {
    return db.prepare('SELECT * FROM scheduled_reports WHERE next_run <= ?').all(todayIso);
  },

  advanceScheduleNextRun(id, nextRunStr) {
    db.prepare('UPDATE scheduled_reports SET next_run = ? WHERE id = ?').run(nextRunStr, id);
  },

  createAutoPdfReport({ name, type, createdBy, filtersJson }) {
    return reportsRepo.createReport({
      name,
      type,
      generatedBy: createdBy,
      filtersJson,
      format: REPORT_FORMATS.PDF,
    });
  },

  getReportDataset(filtersJsonStr, userRole) {
    let filters = {};
    try {
      filters = JSON.parse(filtersJsonStr || '{}');
    } catch {
      filters = {};
    }

    const { whereClause, params } = buildReservationFilterWhere(filters);

    const rowsSql = `
      SELECT
        res.id,
        res.event_date AS eventDate,
        res.start_time AS startTime,
        res.end_time AS endTime,
        v.name AS venueName,
        rso.name AS rsoName,
        rso.type AS rsoType,
        res.event_title AS eventTitle,
        res.status,
        res.submitted_at AS submittedAt,
        res.decided_at AS decidedAt
      FROM reservations res
      JOIN venues v ON res.venue_id = v.id
      JOIN rsos rso ON res.rso_id = rso.id
      ${whereClause}
      ORDER BY res.event_date DESC, res.start_time ASC
    `;
    const rows = db.prepare(rowsSql).all(...params);

    // SQLite-specific: substr(time, 1, 2) hour extraction
    const venueSummarySql = `
      SELECT
        v.name AS venueName,
        v.capacity AS capacity,
        COUNT(res.id) AS totalBookings,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approvedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS deniedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS pendingCount,
        COALESCE(SUM(
          CASE WHEN res.status = ?
          THEN (CAST(substr(res.end_time, 1, 2) AS INTEGER) - CAST(substr(res.start_time, 1, 2) AS INTEGER))
          ELSE 0 END
        ), 0) AS approvedHours
      FROM venues v
      LEFT JOIN reservations res ON res.venue_id = v.id
      LEFT JOIN rsos rso ON res.rso_id = rso.id
      ${whereClause}
      GROUP BY v.id, v.name, v.capacity
      ORDER BY totalBookings DESC, v.name ASC
    `;
    const venueSummary = db
      .prepare(venueSummarySql)
      .all(
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.DENIED,
        RESERVATION_STATUS.PENDING,
        RESERVATION_STATUS.APPROVED,
        ...params
      );

    const rsoSummarySql = `
      SELECT
        rso.name AS rsoName,
        rso.type AS rsoType,
        COUNT(res.id) AS totalRequests,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS approvedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS deniedCount,
        COALESCE(SUM(CASE WHEN res.status = ? THEN 1 ELSE 0 END), 0) AS pendingCount
      FROM reservations res
      JOIN rsos rso ON res.rso_id = rso.id
      JOIN venues v ON res.venue_id = v.id
      ${whereClause}
      GROUP BY rso.id, rso.name, rso.type
      ORDER BY totalRequests DESC, rso.name ASC
    `;
    const rsoSummary = db
      .prepare(rsoSummarySql)
      .all(
        RESERVATION_STATUS.APPROVED,
        RESERVATION_STATUS.DENIED,
        RESERVATION_STATUS.PENDING,
        ...params
      );

    const total = rows.length;
    const approved = rows.filter((r) => r.status === RESERVATION_STATUS.APPROVED).length;
    const denied = rows.filter((r) => r.status === RESERVATION_STATUS.DENIED).length;
    const pending = rows.filter((r) => r.status === RESERVATION_STATUS.PENDING).length;
    const decided = approved + denied;
    const approvalRate = decided > 0 ? `${((approved / decided) * 100).toFixed(1)}%` : 'N/A';
    const denialRate = decided > 0 ? `${((denied / decided) * 100).toFixed(1)}%` : 'N/A';

    return {
      filters,
      isPrivacyRedacted: userRole === ROLES.UNIVERSITY_ADMIN,
      summary: { total, approved, denied, pending, approvalRate, denialRate },
      venueSummary,
      rsoSummary,
      rows,
    };
  },
};

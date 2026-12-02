/**
 * Shared application constants used across both backend (/server) and frontend (/src).
 * Centralizes roles, reservation statuses, RSO categories, report options, permissions,
 * and business rules so magic strings and numbers are never duplicated.
 */

export const ROLES = Object.freeze({
  RSO_OFFICER: 'RSO Officer',
  OSA_STAFF: 'OSA Staff',
  PFGSO_STAFF: 'PFGSO Staff',
  UNIVERSITY_ADMIN: 'University Admin',
  SYSTEM_ADMIN: 'System Admin',
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));

export const ANALYTICS_ROLES = Object.freeze([
  ROLES.OSA_STAFF,
  ROLES.PFGSO_STAFF,
  ROLES.UNIVERSITY_ADMIN,
  ROLES.SYSTEM_ADMIN,
]);

export const REVIEWER_ROLES = Object.freeze([
  ROLES.OSA_STAFF,
  ROLES.PFGSO_STAFF,
  ROLES.SYSTEM_ADMIN,
]);

export const VENUE_MANAGER_ROLES = Object.freeze([
  ROLES.PFGSO_STAFF,
  ROLES.SYSTEM_ADMIN,
]);

export const RESERVATION_CREATOR_ROLES = Object.freeze([
  ROLES.RSO_OFFICER,
  ROLES.SYSTEM_ADMIN,
]);

export const RESERVATION_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Denied',
});

export const ALL_RESERVATION_STATUSES = Object.freeze(Object.values(RESERVATION_STATUS));

export const RSO_TYPES = Object.freeze({
  ACADEMIC: 'academic',
  SOCIO_CIVIC: 'socio-civic',
  RELIGIOUS: 'religious',
});

export const ALL_RSO_TYPES = Object.freeze(Object.values(RSO_TYPES));

export const REPORT_FORMATS = Object.freeze({
  PDF: 'PDF',
  CSV: 'CSV',
});

export const REPORT_TYPES = Object.freeze([
  'Venue Utilization Summary',
  'Reservation Activity Log',
  'RSO Performance & Approval Breakdown',
  'Peak Schedule & Turnaround Audit',
]);

export const SCHEDULE_FREQUENCIES = Object.freeze({
  NONE: 'none',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
});

export const PERMISSIONS = Object.freeze({
  CREATE_RESERVATION: 'create_reservation',
  VIEW_OWN_RESERVATIONS: 'view_own_reservations',
  REVIEW_RESERVATIONS: 'review_reservations',
  VIEW_ANALYTICS: 'view_analytics',
  GENERATE_REPORTS: 'generate_reports',
  MANAGE_VENUES: 'manage_venues',
  MANAGE_USERS: 'manage_users',
});

export const PERMISSION_LABELS = Object.freeze([
  { key: PERMISSIONS.CREATE_RESERVATION, label: 'Create Venue Reservations' },
  { key: PERMISSIONS.VIEW_OWN_RESERVATIONS, label: 'View Reservation Lists' },
  { key: PERMISSIONS.REVIEW_RESERVATIONS, label: 'Approve / Deny Requests' },
  { key: PERMISSIONS.VIEW_ANALYTICS, label: 'Access Analytics Dashboard' },
  { key: PERMISSIONS.GENERATE_REPORTS, label: 'Generate & Export PDF/CSV Reports' },
  { key: PERMISSIONS.MANAGE_VENUES, label: 'Update Venue Availability & Capacity' },
  { key: PERMISSIONS.MANAGE_USERS, label: 'Manage Users & Role Permissions' },
]);

export const BUSINESS_RULES = Object.freeze({
  JWT_EXPIRY: '12h',
  BCRYPT_SALT_ROUNDS: 10,
  MIN_PASSWORD_LENGTH: 6,
  LOGIN_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  LOGIN_RATE_LIMIT_MAX_ATTEMPTS: 25,
  OPERATING_HOURS_PER_DAY: 12, // 08:00 to 20:00
  RESERVATIONS_PAGE_LIMIT: 150,
  AUDIT_LOG_LIMIT: 60,
  TOP_RSOS_LIMIT: 5,
  REPORT_PDF_TOP_RSOS_LIMIT: 15,
  SCHEDULE_CRON_EXPRESSION: '0 * * * *', // Hourly check for due scheduled reports
  JSON_BODY_LIMIT: '1mb',
  MAX_EQUIPMENT_QUANTITY: 50,
});

export const TIME_SLOTS = Object.freeze([
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
]);

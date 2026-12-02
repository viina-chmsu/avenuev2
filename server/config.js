import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { BUSINESS_RULES } from '../shared/constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * Loads environment variables from server/.env (preferred) and falls back to root .env.
 * Existing process.env values always take precedence over file values.
 */
function loadEnvFiles() {
  const candidatePaths = [
    path.join(__dirname, '.env'),
    path.join(projectRoot, '.env'),
  ];

  for (const envPath of candidatePaths) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf-8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

loadEnvFiles();

/**
 * Validate required secrets and credentials at startup.
 * Never use hardcoded fallback defaults for secrets.
 */
const REQUIRED_ENV_VARS = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
const missingVars = REQUIRED_ENV_VARS.filter(
  (key) => !process.env[key] || !String(process.env[key]).trim()
);

if (missingVars.length > 0) {
  console.error(
    `[A-VENUE V2] FATAL CONFIGURATION ERROR: Missing required environment variable(s): ${missingVars.join(', ')}`
  );
  console.error(
    '[A-VENUE V2] Copy server/.env.example to server/.env (or root .env) and fill in all required secrets before starting the server.'
  );
  process.exit(1);
}

if (String(process.env.ADMIN_PASSWORD).length < BUSINESS_RULES.MIN_PASSWORD_LENGTH) {
  console.error(
    `[A-VENUE V2] FATAL CONFIGURATION ERROR: ADMIN_PASSWORD must be at least ${BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters long.`
  );
  process.exit(1);
}

function resolveServerPath(envValue, defaultSegments) {
  if (envValue && String(envValue).trim()) {
    const trimmed = String(envValue).trim();
    return path.isAbsolute(trimmed) ? trimmed : path.resolve(__dirname, trimmed);
  }
  return path.join(__dirname, ...defaultSegments);
}

const rawClientOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const config = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3001),
  clientOrigins: rawClientOrigins,
  dbPath: resolveServerPath(process.env.DB_PATH, ['data', 'avenue.db']),
  backupDir: resolveServerPath(process.env.BACKUP_DIR, ['data', 'backups']),
  schemaPath: path.join(__dirname, 'db', 'schema.sql'),
  jwtSecret: String(process.env.JWT_SECRET),
  jwtExpiry: process.env.JWT_EXPIRY || BUSINESS_RULES.JWT_EXPIRY,
  rateLimitWindowMs: Number(
    process.env.LOGIN_RATE_LIMIT_WINDOW_MS || BUSINESS_RULES.LOGIN_RATE_LIMIT_WINDOW_MS
  ),
  rateLimitMaxAttempts: Number(
    process.env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS || BUSINESS_RULES.LOGIN_RATE_LIMIT_MAX_ATTEMPTS
  ),
  admin: Object.freeze({
    name: (process.env.ADMIN_NAME || 'System Administrator').trim(),
    email: String(process.env.ADMIN_EMAIL).trim().toLowerCase(),
    password: String(process.env.ADMIN_PASSWORD),
  }),
});

export default config;

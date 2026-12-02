import fs from 'fs';
import path from 'path';
import config from '../config.js';
import { checkpointWal } from '../db/connection.js';

if (!fs.existsSync(config.backupDir)) {
  fs.mkdirSync(config.backupDir, { recursive: true });
}

const now = new Date();
const yyyy = now.getFullYear();
const mm = String(now.getMonth() + 1).padStart(2, '0');
const dd = String(now.getDate()).padStart(2, '0');
const hh = String(now.getHours()).padStart(2, '0');
const min = String(now.getMinutes()).padStart(2, '0');

const backupFilename = `avenue-${yyyy}${mm}${dd}-${hh}${min}.db`;
const backupPath = path.join(config.backupDir, backupFilename);

if (!fs.existsSync(config.dbPath)) {
  console.error(`[A-VENUE V2] Source database not found at ${config.dbPath}`);
  process.exit(1);
}

try {
  checkpointWal();
} catch {
  // Ignore if database is not in WAL mode
}

fs.copyFileSync(config.dbPath, backupPath);
console.log(`[A-VENUE V2] Database backed up successfully to: ${backupPath}`);

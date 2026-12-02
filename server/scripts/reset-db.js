import readline from 'readline';
import config from '../config.js';
import { dropAllTables, initDatabase } from '../db/connection.js';

function runReset() {
  dropAllTables();
  initDatabase();
  console.log('\n[A-VENUE V2] Database reset complete.');
  console.log(
    '[A-VENUE V2] Schema recreated and initial System Admin account bootstrapped from environment variables (must_change_password enabled).'
  );
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

console.log('======================================================================');
console.log(`WARNING: This will permanently delete ALL data in: ${config.dbPath}`);
console.log('(reservations, venues, RSOs, equipment, reports, users, and audit logs)');
console.log('and recreate ONLY the System Admin account from your .env file.');
console.log('======================================================================');

rl.question('Type "RESET" to confirm database reset: ', (answer) => {
  rl.close();
  if (answer.trim() === 'RESET') {
    runReset();
    process.exit(0);
  } else {
    console.log('Reset cancelled. Database was not modified.');
    process.exit(1);
  }
});

import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { assertDatabaseConfig, pool } from '../db.js';

const migrationPath = new URL('../../../database/migrations/001_create_learning_tables.sql', import.meta.url);

async function runMigration() {
  assertDatabaseConfig();
  const sql = await readFile(migrationPath, 'utf8');
  await pool.query(sql);
  console.log('Database migration completed successfully.');
}

try {
  await runMigration();
} catch (error) {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

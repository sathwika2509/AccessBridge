import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { assertDatabaseConfig, pool } from '../db.js';

const migrationPaths = [
  new URL('../../../database/migrations/001_create_learning_tables.sql', import.meta.url),
  new URL('../../../database/migrations/002_create_authentication_tables.sql', import.meta.url),
  new URL('../../../database/migrations/003_add_reading_preferences.sql', import.meta.url),
];

async function runMigrations() {
  assertDatabaseConfig();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const migrationPath of migrationPaths) {
      const sql = await readFile(migrationPath, 'utf8');
      await client.query(sql);
    }

    await client.query('COMMIT');
    console.log('Database migrations 001, 002 and 003 completed successfully.');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Database migration rollback failed:', rollbackError.message);
    }

    throw error;
  } finally {
    client.release();
  }
}

try {
  await runMigrations();
} catch (error) {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

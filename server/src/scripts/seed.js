import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { assertDatabaseConfig, pool } from '../db.js';

const seedPath = new URL('../../../database/seed.sql', import.meta.url);

async function seedDatabase() {
  assertDatabaseConfig();
  const sql = await readFile(seedPath, 'utf8');
  await pool.query(sql);
  console.log('Sample learning material and exercises inserted (existing sample rows were kept).');
}

try {
  await seedDatabase();
} catch (error) {
  console.error('Database seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

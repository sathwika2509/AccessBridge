import pg from 'pg';

const { Pool } = pg;

export function assertDatabaseConfig() {
  if (!process.env.PGPASSWORD) {
    throw new Error('PGPASSWORD is not set. Copy server/.env.example to server/.env and enter your PostgreSQL role password.');
  }
}

export const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || 'accessbridge',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

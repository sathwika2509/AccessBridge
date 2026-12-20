import bcrypt from 'bcrypt';
import { Router } from 'express';
import { assertDatabaseConfig, pool } from '../db.js';

const router = Router();
const BCRYPT_SALT_ROUNDS = 12;

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320;
}

router.post('/register', async (request, response) => {
  const email = normalizeEmail(request.body?.email);
  const password = request.body?.password;

  if (!isValidEmail(email)) {
    return response.status(400).json({
      error: 'A valid email address is required.',
    });
  }

  if (
    typeof password !== 'string'
    || password.length < 8
    || password.length > 72
  ) {
    return response.status(400).json({
      error: 'Password must be between 8 and 72 characters.',
    });
  }

  let client;

  try {
    assertDatabaseConfig();
    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    client = await pool.connect();

    await client.query('BEGIN');

    const userResult = await client.query(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       RETURNING id, email, created_at`,
      [email, passwordHash],
    );

    const user = userResult.rows[0];

    await client.query(
      `INSERT INTO accessibility_profiles (user_id)
       VALUES ($1)`,
      [user.id],
    );

    await client.query('COMMIT');

    return response.status(201).json({
      message: 'User registered successfully.',
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Registration transaction rollback failed:', rollbackError.message);
      }
    }

    if (error.code === '23505') {
      return response.status(409).json({
        error: 'An account with this email already exists.',
      });
    }

    console.error('User registration failed:', error.message);
    return response.status(500).json({
      error: 'Unable to register the user.',
    });
  } finally {
    if (client) {
      client.release();
    }
  }
});

export default router;

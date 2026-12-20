import bcrypt from 'bcrypt';
import { Router } from 'express';
import { assertDatabaseConfig, pool } from '../db.js';

const router = Router();
const BCRYPT_SALT_ROUNDS = 12;
const SESSION_COOKIE_NAME = 'connect.sid';

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 320;
}

function regenerateSession(request) {
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) {
        return reject(error);
      }

      return resolve();
    });
  });
}

function saveSession(request) {
  return new Promise((resolve, reject) => {
    request.session.save((error) => {
      if (error) {
        return reject(error);
      }

      return resolve();
    });
  });
}

function destroySession(request) {
  return new Promise((resolve, reject) => {
    request.session.destroy((error) => {
      if (error) {
        return reject(error);
      }

      return resolve();
    });
  });
}

function getSessionCookieOptions(request) {
  const { path, httpOnly, secure, sameSite } = request.session.cookie;
  return { path, httpOnly, secure, sameSite };
}

router.get('/me', async (request, response) => {
  const userId = request.session?.userId;

  if (!Number.isSafeInteger(userId) || userId < 1) {
    return response.status(401).json({
      error: 'Authentication required.',
    });
  }

  const cookieOptions = getSessionCookieOptions(request);

  try {
    assertDatabaseConfig();
    const result = await pool.query(
      `SELECT id, email, created_at
       FROM users
       WHERE id = $1`,
      [userId],
    );
    const user = result.rows[0];

    if (!user) {
      try {
        await destroySession(request);
      } catch (error) {
        console.error('Stale authentication session cleanup failed:', error.message);
      }

      response.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
      return response.status(401).json({
        error: 'Authentication required.',
      });
    }

    return response.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    console.error('Authentication status check failed:', error.message);
    return response.status(500).json({
      error: 'Unable to check authentication status.',
    });
  }
});

router.post('/logout', async (request, response) => {
  const cookieOptions = getSessionCookieOptions(request);

  try {
    await destroySession(request);
  } catch (error) {
    response.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
    console.error('User logout failed:', error.message);
    return response.status(500).json({
      error: 'Unable to log out.',
    });
  }

  response.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
  return response.status(200).json({
    message: 'Logged out successfully.',
  });
});

router.post('/login', async (request, response) => {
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

  let sessionSetupAttempted = false;

  try {
    assertDatabaseConfig();
    const result = await pool.query(
      `SELECT id, email, password_hash, created_at
       FROM users
       WHERE email = $1`,
      [email],
    );
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return response.status(401).json({
        error: 'Invalid email or password.',
      });
    }

    sessionSetupAttempted = true;
    await regenerateSession(request);
    request.session.userId = user.id;
    await saveSession(request);

    return response.status(200).json({
      message: 'Login successful.',
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    if (sessionSetupAttempted && request.session) {
      try {
        await destroySession(request);
      } catch (sessionError) {
        console.error('Login session cleanup failed:', sessionError.message);
      }
    }

    console.error('User login failed:', error.message);
    return response.status(500).json({
      error: 'Unable to log in.',
    });
  }
});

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

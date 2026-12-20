
import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { pool } from './db.js';
import learningMaterialsRouter from './routes/learningMaterials.js';
import authRouter from './routes/auth.js';
import accessibilityProfileRouter from './routes/accessibilityProfile.js';
import documentsRouter from './routes/documents.js';

const app = express();
const port = process.env.PORT || 3000;
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error('SESSION_SECRET is not set. Add a long, random value to server/.env.');
}

const PgSessionStore = connectPgSimple(session);

app.use(express.json());

app.use(session({
  store: new PgSessionStore({
    pool,
    tableName: 'sessions',
    createTableIfMissing: false,
  }),
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

// Learning materials routes
app.use('/api/learning-materials', learningMaterialsRouter);

// Authentication routes
app.use('/api/auth', authRouter);

// Accessibility profile routes
app.use('/api/accessibility-profile', accessibilityProfileRouter);

// Document Accessibility Studio routes
app.use('/api/documents', documentsRouter);

// General health check
app.get('/api/health', (request, response) => {
  response.json({
    status: 'ok',
    message: 'AccessBridge backend is running',
  });
});

// Database health check
app.get('/api/health/db', async (request, response) => {
  try {
    const result = await pool.query('SELECT NOW() AS database_time');

    response.json({
      status: 'ok',
      message: 'PostgreSQL connection is working',
      databaseTime: result.rows[0].database_time,
    });
  } catch (error) {
    console.error('Database health check failed:', error.message);

    response.status(503).json({
      status: 'error',
      message: 'PostgreSQL is unavailable. Check the database service and server environment settings.',
    });
  }
});

// Global error handler
app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && 'body' in error) {
    return response.status(400).json({
      error: 'Request body must contain valid JSON.',
    });
  }

  console.error('Unhandled API error:', error.message);

  return response.status(500).json({
    error: 'An unexpected server error occurred.',
  });
});

// Start server
app.listen(port, () => {
  console.log(`AccessBridge API listening at http://localhost:${port}`);
});
import 'dotenv/config';
import express from 'express';
import { pool } from './db.js';
import learningMaterialsRouter from './routes/learningMaterials.js';

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use('/api/learning-materials', learningMaterialsRouter);

app.get('/api/health', (request, response) => {
  response.json({
    status: 'ok',
    message: 'AccessBridge backend is running',
  });
});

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

app.listen(port, () => {
  console.log(`AccessBridge API listening at http://localhost:${port}`);
});

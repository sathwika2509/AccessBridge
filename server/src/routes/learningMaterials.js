import { Router } from 'express';
import { assertDatabaseConfig, pool } from '../db.js';

const router = Router();

function parseMaterialId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

router.get('/', async (request, response, next) => {
  try {
    assertDatabaseConfig();
    const result = await pool.query(
      `SELECT id, title, category, reading_minutes, introduction, created_at, updated_at
       FROM learning_materials
       ORDER BY id`,
    );
    response.json({ learningMaterials: result.rows });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/exercises', async (request, response, next) => {
  const materialId = parseMaterialId(request.params.id);
  if (!materialId) {
    return response.status(400).json({ error: 'Learning material ID must be a positive number.' });
  }

  try {
    assertDatabaseConfig();
    const materialResult = await pool.query(
      'SELECT id FROM learning_materials WHERE id = $1',
      [materialId],
    );
    if (materialResult.rowCount === 0) {
      return response.status(404).json({ error: 'Learning material was not found.' });
    }

    const result = await pool.query(
      `SELECT id, learning_material_id, prompt, options, correct_answer_index, explanation, display_order, created_at, updated_at
       FROM exercises
       WHERE learning_material_id = $1
       ORDER BY display_order, id`,
      [materialId],
    );
    return response.json({ exercises: result.rows });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (request, response, next) => {
  const materialId = parseMaterialId(request.params.id);
  if (!materialId) {
    return response.status(400).json({ error: 'Learning material ID must be a positive number.' });
  }

  try {
    assertDatabaseConfig();
    const materialResult = await pool.query(
      `SELECT id, title, category, reading_minutes, introduction, content, transcript, created_at, updated_at
       FROM learning_materials
       WHERE id = $1`,
      [materialId],
    );
    if (materialResult.rowCount === 0) {
      return response.status(404).json({ error: 'Learning material was not found.' });
    }

    const exercisesResult = await pool.query(
      `SELECT id, learning_material_id, prompt, options, correct_answer_index, explanation, display_order, created_at, updated_at
       FROM exercises
       WHERE learning_material_id = $1
       ORDER BY display_order, id`,
      [materialId],
    );

    return response.json({
      learningMaterial: materialResult.rows[0],
      exercises: exercisesResult.rows,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;

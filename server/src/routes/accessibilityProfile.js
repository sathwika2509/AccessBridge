import { Router } from 'express';
import { assertDatabaseConfig, pool } from '../db.js';

const router = Router();
const FONT_SIZES = ['normal', 'large', 'extra-large'];
const LINE_SPACING = ['normal', 'relaxed', 'wide'];
const LETTER_SPACING = ['normal', 'wide', 'extra-wide'];
const READING_WIDTH = ['narrow', 'comfortable', 'wide'];

function getAuthenticatedUserId(request) {
  const userId = request.session?.userId;
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}

function formatProfile(row) {
  return {
    fontSize: row.font_size,
    highContrast: row.high_contrast,
    largeTargets: row.large_targets,
    simplifiedNavigation: row.simplified_navigation,
    readAloud: row.read_aloud,
    lineSpacing: row.line_spacing,
    letterSpacing: row.letter_spacing,
    readingWidth: row.reading_width,
    distractionFree: row.distraction_free,
    speechRate: Number(row.speech_rate),
  };
}

router.get('/', async (request, response) => {
  const userId = getAuthenticatedUserId(request);

  if (!userId) {
    return response.status(401).json({
      error: 'Authentication required.',
    });
  }

  try {
    assertDatabaseConfig();

    const result = await pool.query(
      `SELECT font_size, high_contrast, large_targets,
              simplified_navigation, read_aloud,
              line_spacing, letter_spacing, reading_width,
              distraction_free, speech_rate
       FROM accessibility_profiles
       WHERE user_id = $1`,
      [userId],
    );

    if (result.rowCount === 0) {
      return response.status(404).json({
        error: 'Accessibility profile was not found.',
      });
    }

    return response.status(200).json({
      profile: formatProfile(result.rows[0]),
    });
  } catch (error) {
    console.error('Accessibility profile retrieval failed:', error.message);
    return response.status(500).json({
      error: 'Unable to retrieve the accessibility profile.',
    });
  }
});

router.put('/', async (request, response) => {
  const userId = getAuthenticatedUserId(request);

  if (!userId) {
    return response.status(401).json({
      error: 'Authentication required.',
    });
  }

  const {
    fontSize,
    highContrast,
    largeTargets,
    simplifiedNavigation,
    readAloud,
    lineSpacing,
    letterSpacing,
    readingWidth,
    distractionFree,
    speechRate,
  } = request.body || {};

  if (!FONT_SIZES.includes(fontSize)) {
    return response.status(400).json({
      error: 'fontSize must be normal, large, or extra-large.',
    });
  }

  const booleanPreferences = {
    highContrast,
    largeTargets,
    simplifiedNavigation,
    readAloud,
    distractionFree,
  };

  for (const [name, value] of Object.entries(booleanPreferences)) {
    if (typeof value !== 'boolean') {
      return response.status(400).json({
        error: `${name} must be a boolean.`,
      });
    }
  }

  if (!LINE_SPACING.includes(lineSpacing)) {
    return response.status(400).json({
      error: 'lineSpacing must be normal, relaxed, or wide.',
    });
  }

  if (!LETTER_SPACING.includes(letterSpacing)) {
    return response.status(400).json({
      error: 'letterSpacing must be normal, wide, or extra-wide.',
    });
  }

  if (!READING_WIDTH.includes(readingWidth)) {
    return response.status(400).json({
      error: 'readingWidth must be narrow, comfortable, or wide.',
    });
  }

  if (typeof speechRate !== 'number' || !Number.isFinite(speechRate) || speechRate < 0.5 || speechRate > 2) {
    return response.status(400).json({
      error: 'speechRate must be a number from 0.5 to 2.',
    });
  }

  try {
    assertDatabaseConfig();

    const result = await pool.query(
      `UPDATE accessibility_profiles
       SET font_size = $1,
           high_contrast = $2,
           large_targets = $3,
           simplified_navigation = $4,
           read_aloud = $5,
           line_spacing = $6,
           letter_spacing = $7,
           reading_width = $8,
           distraction_free = $9,
           speech_rate = $10,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $11
       RETURNING font_size, high_contrast, large_targets,
                 simplified_navigation, read_aloud,
                 line_spacing, letter_spacing, reading_width,
                 distraction_free, speech_rate`,
      [
        fontSize,
        highContrast,
        largeTargets,
        simplifiedNavigation,
        readAloud,
        lineSpacing,
        letterSpacing,
        readingWidth,
        distractionFree,
        speechRate,
        userId,
      ],
    );

    if (result.rowCount === 0) {
      return response.status(404).json({
        error: 'Accessibility profile was not found.',
      });
    }

    return response.status(200).json({
      profile: formatProfile(result.rows[0]),
    });
  } catch (error) {
    console.error('Accessibility profile update failed:', error.message);
    return response.status(500).json({
      error: 'Unable to update the accessibility profile.',
    });
  }
});

export default router;

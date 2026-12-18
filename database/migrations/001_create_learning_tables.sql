CREATE TABLE IF NOT EXISTS learning_materials (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL UNIQUE,
  category VARCHAR(120) NOT NULL,
  reading_minutes INTEGER NOT NULL DEFAULT 5 CHECK (reading_minutes > 0),
  introduction TEXT NOT NULL,
  content JSONB NOT NULL,
  transcript TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exercises (
  id SERIAL PRIMARY KEY,
  learning_material_id INTEGER NOT NULL REFERENCES learning_materials(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_answer_index INTEGER NOT NULL CHECK (correct_answer_index >= 0),
  explanation TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1 CHECK (display_order > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT exercises_options_are_array CHECK (jsonb_typeof(options) = 'array'),
  CONSTRAINT exercises_answer_is_in_options CHECK (correct_answer_index < jsonb_array_length(options)),
  CONSTRAINT exercises_material_order_unique UNIQUE (learning_material_id, display_order)
);

CREATE INDEX IF NOT EXISTS exercises_learning_material_id_idx
  ON exercises (learning_material_id, display_order);

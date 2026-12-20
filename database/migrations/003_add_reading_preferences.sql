ALTER TABLE accessibility_profiles
  ADD COLUMN IF NOT EXISTS line_spacing VARCHAR(20) NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS letter_spacing VARCHAR(20) NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS reading_width VARCHAR(20) NOT NULL DEFAULT 'comfortable',
  ADD COLUMN IF NOT EXISTS distraction_free BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS speech_rate NUMERIC(3,2) NOT NULL DEFAULT 1.00;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'accessibility_profiles_line_spacing_check'
  ) THEN
    ALTER TABLE accessibility_profiles
      ADD CONSTRAINT accessibility_profiles_line_spacing_check
      CHECK (line_spacing IN ('normal', 'relaxed', 'wide'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'accessibility_profiles_letter_spacing_check'
  ) THEN
    ALTER TABLE accessibility_profiles
      ADD CONSTRAINT accessibility_profiles_letter_spacing_check
      CHECK (letter_spacing IN ('normal', 'wide', 'extra-wide'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'accessibility_profiles_reading_width_check'
  ) THEN
    ALTER TABLE accessibility_profiles
      ADD CONSTRAINT accessibility_profiles_reading_width_check
      CHECK (reading_width IN ('narrow', 'comfortable', 'wide'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'accessibility_profiles_speech_rate_check'
  ) THEN
    ALTER TABLE accessibility_profiles
      ADD CONSTRAINT accessibility_profiles_speech_rate_check
      CHECK (speech_rate >= 0.50 AND speech_rate <= 2.00);
  END IF;
END $$;

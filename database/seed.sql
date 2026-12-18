INSERT INTO learning_materials (
  title,
  category,
  reading_minutes,
  introduction,
  content,
  transcript
)
VALUES (
  'Designing for clear communication',
  'Digital accessibility',
  5,
  'Good digital communication does not depend on only one sense. Clear instructions, readable text and well-organised information help more people take part.',
  '[{"heading":"Make important information easy to find","body":"Use meaningful headings to break a page into sections. Put instructions next to the action they describe, and use specific labels such as “Save changes” instead of a vague label such as “Submit”."},{"heading":"Offer more than one way to understand","body":"If a lesson includes audio, provide a transcript of the words that were actually spoken. Transcripts let a reader take in information at their own pace and are useful in quiet or noisy places. A transcript should match its source content; it is not automatically produced here."},{"heading":"Give people time and control","body":"Let people pause, stop or review learning content. Avoid making essential information depend on a timed interaction, a sound, or a precise mouse movement."}]'::jsonb,
  'Designing for clear communication. Good digital communication does not depend on only one sense. Clear instructions, readable text and well-organised information help more people take part. Make important information easy to find. Use meaningful headings to break a page into sections. Put instructions next to the action they describe, and use specific labels such as Save changes instead of a vague label such as Submit. Offer more than one way to understand. If a lesson includes audio, provide a transcript of the words that were actually spoken. Transcripts let a reader take in information at their own pace and are useful in quiet or noisy places. A transcript should match its source content; it is not automatically produced here. Give people time and control. Let people pause, stop or review learning content. Avoid making essential information depend on a timed interaction, a sound, or a precise mouse movement.'
)
ON CONFLICT (title) DO NOTHING;

INSERT INTO exercises (
  learning_material_id,
  prompt,
  options,
  correct_answer_index,
  explanation,
  display_order
)
SELECT
  learning_materials.id,
  exercise.prompt,
  exercise.options::jsonb,
  exercise.correct_answer_index,
  exercise.explanation,
  exercise.display_order
FROM learning_materials
CROSS JOIN (VALUES
  (
    'What should accompany lesson audio so learners can read it at their own pace?',
    '["A transcript of the spoken content", "A brighter background colour", "A shorter page title"]',
    0,
    'A transcript gives people a text version of the audio to read and review.',
    1
  ),
  (
    'Where should instructions appear?',
    '["Only on a separate help page", "Close to the action they describe", "Inside an image with no text alternative"]',
    1,
    'Instructions are easier to use when they appear close to the related action.',
    2
  )
) AS exercise(prompt, options, correct_answer_index, explanation, display_order)
WHERE learning_materials.title = 'Designing for clear communication'
ON CONFLICT (learning_material_id, display_order) DO NOTHING;

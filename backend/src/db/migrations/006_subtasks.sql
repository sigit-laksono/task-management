-- Replace single-line next_action with structured sub-tasks checklist.
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS subtasks JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Preserve any existing next_action as the first open sub-task.
UPDATE tickets
SET subtasks = jsonb_build_array(
  jsonb_build_object(
    'id', gen_random_uuid()::text,
    'title', btrim(next_action),
    'done', false
  )
)
WHERE btrim(next_action) <> '' AND subtasks = '[]'::jsonb;

-- Iterasi 1: "Dikerjakan" (status in_progress) and "Fokus Hari Ini" (is_focused) are one concept.
-- After this migration the database guarantees is_focused = (status = 'in_progress').

-- Focused tickets that were still waiting to start become in_progress.
UPDATE tickets
SET status = 'in_progress'
WHERE is_focused = TRUE AND status IN ('inbox', 'queued');

-- A parked (snoozed) ticket cannot hold a focus slot.
UPDATE tickets
SET status = 'queued'
WHERE status = 'in_progress' AND snoozed_until IS NOT NULL AND snoozed_until > NOW();

UPDATE tickets SET is_focused = (status = 'in_progress');

-- Enforce the focus limit (3) on existing data: keep the most recently touched tickets.
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY last_touched_at DESC) AS rn
  FROM tickets
  WHERE status = 'in_progress'
)
UPDATE tickets t
SET status = 'queued', is_focused = FALSE
FROM ranked r
WHERE t.id = r.id AND r.rn > 3;

ALTER TABLE tickets
  ADD CONSTRAINT tickets_focus_matches_status
  CHECK (is_focused = (status = 'in_progress'));

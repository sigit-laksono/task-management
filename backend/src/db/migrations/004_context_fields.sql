-- Iterasi 3: keep context on the ticket so it can be resumed without re-reading everything.
ALTER TABLE tickets
  -- One short line: what is the very next physical step.
  ADD COLUMN IF NOT EXISTS next_action TEXT NOT NULL DEFAULT '',
  -- Nunggu Orang: what we are waiting for, from whom.
  ADD COLUMN IF NOT EXISTS waiting_for TEXT NOT NULL DEFAULT '',
  -- Nunggu Orang: when the ball went to the other side, and when to chase it.
  ADD COLUMN IF NOT EXISTS waiting_since TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ NULL;

-- Tickets already waiting get a starting point and a follow-up 3 days from their last touch.
UPDATE tickets
SET waiting_since = last_touched_at,
    follow_up_at = last_touched_at + INTERVAL '3 days'
WHERE status = 'waiting_on_them' AND waiting_since IS NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_follow_up
  ON tickets (follow_up_at)
  WHERE follow_up_at IS NOT NULL;

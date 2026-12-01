-- Parkir: where the owner stopped last time, so resuming a ticket doesn't start from zero.
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS last_stop TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS last_stop_at TIMESTAMPTZ NULL;

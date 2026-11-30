-- Initial schema for Personal Ticket & Opty Radar

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_bucket') THEN
    CREATE TYPE ticket_bucket AS ENUM ('kantor', 'personal');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_status') THEN
    CREATE TYPE ticket_status AS ENUM (
      'inbox',
      'queued',
      'in_progress',
      'waiting_on_them',
      'done',
      'archived'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_priority') THEN
    CREATE TYPE ticket_priority AS ENUM ('low', 'normal', 'high', 'urgent');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_source') THEN
    CREATE TYPE ticket_source AS ENUM ('mcp', 'web_form', 'manual');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'note_author_type') THEN
    CREATE TYPE note_author_type AS ENUM ('owner', 'mcp_agent', 'requester');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'note_visibility') THEN
    CREATE TYPE note_visibility AS ENUM ('internal', 'public');
  END IF;
END
$$;

CREATE SEQUENCE IF NOT EXISTS ticket_code_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code VARCHAR(32) NOT NULL UNIQUE DEFAULT ('REQ-' || lpad(nextval('ticket_code_seq')::text, 3, '0')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  bucket ticket_bucket NOT NULL DEFAULT 'kantor',
  status ticket_status NOT NULL DEFAULT 'inbox',
  priority ticket_priority NOT NULL DEFAULT 'normal',
  is_focused BOOLEAN NOT NULL DEFAULT FALSE,
  requester_name TEXT NOT NULL DEFAULT '',
  requester_contact TEXT NOT NULL DEFAULT '',
  source ticket_source NOT NULL DEFAULT 'manual',
  public_token VARCHAR(64) NOT NULL UNIQUE,
  due_at TIMESTAMPTZ NULL,
  snoozed_until TIMESTAMPTZ NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_touched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ticket_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_type note_author_type NOT NULL,
  visibility note_visibility NOT NULL DEFAULT 'internal',
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tickets_status_bucket
  ON tickets (status, bucket);

CREATE INDEX IF NOT EXISTS idx_tickets_focused
  ON tickets (is_focused)
  WHERE is_focused = TRUE;

CREATE INDEX IF NOT EXISTS idx_tickets_snoozed_until
  ON tickets (snoozed_until)
  WHERE snoozed_until IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_due_at
  ON tickets (due_at)
  WHERE due_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tickets_last_touched
  ON tickets (last_touched_at);

CREATE INDEX IF NOT EXISTS idx_tickets_search_tsv
  ON tickets USING GIN (
    to_tsvector(
      'simple',
      coalesce(ticket_code, '') || ' ' ||
      coalesce(title, '') || ' ' ||
      coalesce(description, '') || ' ' ||
      coalesce(requester_name, '')
    )
  );

CREATE INDEX IF NOT EXISTS idx_ticket_notes_ticket_created
  ON ticket_notes (ticket_id, created_at ASC);

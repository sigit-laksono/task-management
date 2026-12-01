-- Split third-party / internal escalation hold from waiting on customer confirmation.
ALTER TYPE ticket_status ADD VALUE IF NOT EXISTS 'on_hold' AFTER 'waiting_on_them';

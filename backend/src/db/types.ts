export type TicketBucket = "kantor" | "personal";

export type TicketStatus =
  | "inbox"
  | "queued"
  | "in_progress"
  | "waiting_on_them"
  | "done"
  | "archived";

export type TicketPriority = "low" | "normal" | "high" | "urgent";

export type TicketSource = "mcp" | "web_form" | "manual";

export type NoteAuthorType = "owner" | "mcp_agent" | "requester";

export type NoteVisibility = "internal" | "public";

export interface TicketRow {
  id: string;
  ticket_code: string;
  title: string;
  description: string;
  bucket: TicketBucket;
  status: TicketStatus;
  priority: TicketPriority;
  is_focused: boolean;
  requester_name: string;
  requester_contact: string;
  source: TicketSource;
  public_token: string;
  due_at: Date | null;
  snoozed_until: Date | null;
  metadata: Record<string, unknown>;
  next_action: string;
  waiting_for: string;
  waiting_since: Date | null;
  follow_up_at: Date | null;
  last_touched_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface TicketNoteRow {
  id: string;
  ticket_id: string;
  author_type: NoteAuthorType;
  visibility: NoteVisibility;
  content: string;
  created_at: Date;
}

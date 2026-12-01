export type TicketBucket = "kantor" | "personal";
export type TicketStatus =
  | "inbox"
  | "queued"
  | "in_progress"
  | "waiting_on_them"
  | "on_hold"
  | "done"
  | "archived";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export type TicketSource = "mcp" | "web_form" | "manual";
export type NoteAuthorType = "owner" | "mcp_agent" | "requester";
export type NoteVisibility = "internal" | "public";

export interface TicketSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Ticket {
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
  due_at: string | null;
  snoozed_until: string | null;
  metadata: Record<string, unknown>;
  next_action: string;
  subtasks: TicketSubtask[];
  waiting_for: string;
  waiting_since: string | null;
  follow_up_at: string | null;
  /** Parkir: one line of where the owner stopped last time. */
  last_stop: string;
  last_stop_at: string | null;
  last_touched_at: string;
  created_at: string;
  updated_at: string;
}

export interface TicketNote {
  id: string;
  ticket_id: string;
  author_type: NoteAuthorType;
  visibility: NoteVisibility;
  content: string;
  created_at: string;
}

export interface TicketWithNotes extends Ticket {
  notes: TicketNote[];
}

export interface CatchupBrief {
  counts: {
    all_active: number;
    kantor: number;
    personal: number;
    inbox: number;
    queued: number;
    in_progress: number;
    waiting_on_them: number;
    on_hold: number;
    done: number;
    snoozed: number;
  };
  inbox_count: number;
  due_soon_count: number;
  overdue_count: number;
  stale_count: number;
  stale_tickets: Ticket[];
  follow_up_due_count: number;
  follow_up_due_tickets: Ticket[];
  due_soon_tickets: Ticket[];
  focused_tickets: Ticket[];
  waiting_tickets: Ticket[];
  last_owner_seen_at: string | null;
  last_mcp_agent: { name: string; seen_at: string } | null;
  focus_limit: number;
}

export interface PublicTrackingData {
  ticket_code: string;
  title: string;
  description: string;
  status: Exclude<TicketStatus, "archived">;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  public_notes: Array<{
    id: string;
    author_type: NoteAuthorType;
    content: string;
    created_at: string;
  }>;
}

export type TicketPatch = Partial<{
  title: string;
  description: string;
  bucket: TicketBucket;
  status: TicketStatus;
  priority: TicketPriority;
  is_focused: boolean;
  due_at: string | null;
  snoozed_until: string | null;
  requester_name: string;
  requester_contact: string;
  next_action: string;
  subtasks: TicketSubtask[];
  waiting_for: string;
  follow_up_at: string | null;
  last_stop: string;
  swap_out_code: string;
}>;

/** Fields a patch can restore, used to build an Undo for an action. */
const UNDOABLE_FIELDS = [
  "title",
  "description",
  "bucket",
  "status",
  "priority",
  "due_at",
  "snoozed_until",
  "requester_name",
  "requester_contact",
  "next_action",
  "subtasks",
  "waiting_for",
  "follow_up_at",
] as const;

/**
 * Builds the patch that reverts `patch` on `before`.
 * Changing status into or out of Nunggu Orang also touches the waiting fields, so those are restored too.
 */
export function buildUndoPatch(before: Ticket, patch: TicketPatch): TicketPatch {
  const undo: Record<string, unknown> = {};
  for (const field of UNDOABLE_FIELDS) {
    if (field in patch) undo[field] = before[field];
  }
  // Snoozing or status changes can move a ticket between Antre / Dikerjakan / Nunggu Orang,
  // so an undo always puts the status back, plus the waiting bookkeeping when it was waiting.
  undo.status = before.status;
  if (before.status === "waiting_on_them" || before.status === "on_hold") {
    undo.waiting_for = before.waiting_for;
    undo.follow_up_at = before.follow_up_at;
  }
  if (before.snoozed_until && new Date(before.snoozed_until).getTime() > Date.now()) {
    undo.snoozed_until = before.snoozed_until;
  } else if ("snoozed_until" in patch) {
    undo.snoozed_until = null;
  }
  return undo as TicketPatch;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

/** Returns the current focus tickets when the server rejected an action because Fokus is full. */
export function getFocusFullTickets(err: unknown): Ticket[] | null {
  if (err instanceof ApiError && err.body.code === "FOCUS_FULL" && Array.isArray(err.body.focused)) {
    return err.body.focused as Ticket[];
  }
  return null;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body.error || `Request failed (${res.status})`, body);
  }
  return body as T;
}

export interface RuntimeSettings {
  app_base_url: string;
  app_base_url_source: "settings" | "env";
  admin_password_source: "settings" | "env" | "setup_required";
  mcp_bearer_token: string;
  mcp_endpoint_url: string;
  mcp_token_source: "settings" | "env" | "auto";
  session_secret_source: "settings" | "env" | "auto";
  runtime: {
    node_env: string;
    port: number;
    database_target: string;
  };
  updated_at: string | null;
}

export const api = {
  auth: {
    me: () => requestJson<{ authenticated: boolean; setup_required: boolean }>("/api/auth/me"),
    setup: (password: string) =>
      requestJson<{ authenticated: boolean; setup_required: boolean }>("/api/auth/setup", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    login: (password: string) =>
      requestJson<{ authenticated: boolean; setup_required: boolean }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    logout: () =>
      requestJson<{ authenticated: boolean }>("/api/auth/logout", {
        method: "POST",
      }),
  },

  public: {
    submitTicket: (payload: {
      requester_name: string;
      requester_contact: string;
      bucket: TicketBucket;
      description: string;
      due_at?: string | null;
      website?: string;
    }) =>
      requestJson<{
        ticket_code: string;
        public_token: string;
        tracking_url: string;
      }>("/api/public/tickets", {
        method: "POST",
        body: JSON.stringify(payload),
      }),

    track: (token: string) =>
      requestJson<PublicTrackingData>(`/api/public/track/${encodeURIComponent(token)}`),
  },

  owner: {
    getCatchup: (markSeen = true) =>
      requestJson<CatchupBrief>(`/api/catchup${markSeen ? "" : "?mark_seen=false"}`),

    listTickets: (params?: {
      bucket?: TicketBucket;
      status?: TicketStatus;
      statuses?: TicketStatus[];
      snoozed?: "exclude" | "include" | "only";
      q?: string;
      include_archived?: boolean;
      done_within_days?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params?.bucket) qs.set("bucket", params.bucket);
      if (params?.status) qs.set("status", params.status);
      if (params?.statuses?.length) qs.set("statuses", params.statuses.join(","));
      if (params?.include_archived) qs.set("include_archived", "true");
      if (params?.done_within_days) qs.set("done_within_days", String(params.done_within_days));
      if (params?.snoozed) qs.set("snoozed", params.snoozed);
      if (params?.q) qs.set("q", params.q);
      if (params?.limit) qs.set("limit", String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return requestJson<{ tickets: Ticket[] }>(`/api/tickets${suffix}`);
    },

    createTicket: (payload: {
      title: string;
      description?: string;
      bucket: TicketBucket;
      priority?: TicketPriority;
      is_focused?: boolean;
      requester_name?: string;
      requester_contact?: string;
      due_at?: string | null;
      next_action?: string;
      subtasks?: Array<{ id?: string; title: string; done?: boolean }>;
      swap_out_code?: string;
    }) =>
      requestJson<{ ticket: Ticket; tracking_url: string }>("/api/tickets", {
        method: "POST",
        body: JSON.stringify(payload),
      }),

    getTicket: (code: string) =>
      requestJson<{ ticket: TicketWithNotes; tracking_url: string }>(
        `/api/tickets/${encodeURIComponent(code)}`
      ),

    updateTicket: (code: string, patch: TicketPatch) =>
      requestJson<{ ticket: Ticket }>(`/api/tickets/${encodeURIComponent(code)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),

    addNote: (code: string, payload: { content: string; visibility: NoteVisibility }) =>
      requestJson<{ note: TicketNote }>(
        `/api/tickets/${encodeURIComponent(code)}/notes`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),

    settings: {
      get: () => requestJson<{ settings: RuntimeSettings }>("/api/settings"),
      updateGeneral: (payload: { app_base_url: string }) =>
        requestJson<{ settings: RuntimeSettings }>("/api/settings/general", {
          method: "PATCH",
          body: JSON.stringify(payload),
        }),
      changePassword: (payload: { current_password: string; new_password: string }) =>
        requestJson<{ settings: RuntimeSettings }>("/api/settings/password", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      rotateMcpToken: () =>
        requestJson<{ settings: RuntimeSettings }>("/api/settings/mcp-token/rotate", {
          method: "POST",
        }),
      rotateSessionSecret: () =>
        requestJson<{ settings: RuntimeSettings }>("/api/settings/session-secret/rotate", {
          method: "POST",
        }),
    },
  },
};

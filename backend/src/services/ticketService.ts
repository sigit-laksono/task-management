import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { getEffectiveAppBaseUrl } from "./settingsService.js";
import { query, withTransaction } from "../db/pool.js";
import { wibMorningInDays } from "../lib/dates.js";
import {
  FOCUS_LIMIT,
  FOLLOW_UP_DEFAULT_DAYS,
  TicketRuleError,
  lastStopNoteContent,
  normalizeLastStop,
  normalizeSubtasks,
  publicDescription,
  resolveCreateStatus,
  resolveStatusPatch,
  resolveWaitingPatch,
  type ResolvedWaiting,
  type SubtaskInput,
} from "./ticketRules.js";
import type {
  NoteAuthorType,
  NoteVisibility,
  TicketBucket,
  TicketNoteRow,
  TicketPriority,
  TicketRow,
  TicketSource,
  TicketStatus,
} from "../db/types.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CreateTicketInput {
  title: string;
  description?: string;
  bucket?: TicketBucket;
  status?: TicketStatus;
  priority?: TicketPriority;
  is_focused?: boolean;
  requester_name?: string;
  requester_contact?: string;
  source: TicketSource;
  due_at?: string | null;
  metadata?: Record<string, unknown>;
  next_action?: string;
  subtasks?: SubtaskInput[];
  /** When Fokus is full, return this in_progress ticket to Antre to make room. */
  swap_out_code?: string;
}

export interface ListTicketsFilter {
  bucket?: TicketBucket;
  status?: TicketStatus;
  statuses?: TicketStatus[];
  priority?: TicketPriority;
  is_focused?: boolean;
  snoozed?: "exclude" | "include" | "only";
  q?: string;
  /** Include archived tickets when no status filter is given (used by search). */
  include_archived?: boolean;
  /** Only return done tickets updated within this many days (other statuses unaffected). */
  done_within_days?: number;
  limit?: number;
}

export interface UpdateTicketInput {
  title?: string;
  description?: string;
  bucket?: TicketBucket;
  status?: TicketStatus;
  priority?: TicketPriority;
  is_focused?: boolean;
  due_at?: string | null;
  snoozed_until?: string | null;
  metadata?: Record<string, unknown>;
  requester_name?: string;
  requester_contact?: string;
  next_action?: string;
  subtasks?: SubtaskInput[];
  waiting_for?: string;
  follow_up_at?: string | null;
  /** Parkir: where the owner stopped. A new non-empty value is also kept as an internal note. "" clears it. */
  last_stop?: string;
  /** Who is making the change; used as the author of the parkir note. */
  actor?: Extract<NoteAuthorType, "owner" | "mcp_agent">;
  /** When Fokus is full, return this in_progress ticket to Antre to make room. */
  swap_out_code?: string;
}

export interface AddNoteInput {
  content: string;
  authorType: NoteAuthorType;
  visibility?: NoteVisibility;
}

export interface TicketWithNotes extends TicketRow {
  notes: TicketNoteRow[];
}

export function buildTrackingUrl(publicToken: string): string {
  const base = getEffectiveAppBaseUrl();
  return `${base}/t/${publicToken}`;
}

/**
 * Makes sure there is a free Fokus slot before a ticket enters in_progress.
 * Serialized with an advisory lock so two parallel requests (web + MCP) cannot both take the last slot.
 * Throws FOCUS_FULL (409) when full, unless `swapOutCode` names a focused ticket to send back to Antre.
 */
async function claimFocusSlot(
  client: PoolClient,
  enteringTicketId: string | null,
  swapOutCode?: string
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('ticket_focus_slots'))");

  const res = await client.query<TicketRow>(
    `SELECT * FROM tickets
     WHERE status = 'in_progress' AND ($1::uuid IS NULL OR id <> $1::uuid)
     ORDER BY last_touched_at DESC`,
    [enteringTicketId]
  );
  const focused = res.rows;
  if (focused.length < FOCUS_LIMIT) return;

  if (swapOutCode) {
    const target = focused.find(
      (t) => t.ticket_code.toUpperCase() === swapOutCode.trim().toUpperCase()
    );
    if (!target) {
      throw new TicketRuleError(
        "INVALID_SWAP",
        `${swapOutCode} tidak sedang ada di Fokus Hari Ini.`,
        400,
        { limit: FOCUS_LIMIT, focused }
      );
    }
    if (focused.length - 1 < FOCUS_LIMIT) {
      await client.query(
        `UPDATE tickets
         SET status = 'queued', is_focused = FALSE, last_touched_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [target.id]
      );
      return;
    }
  }

  throw new TicketRuleError(
    "FOCUS_FULL",
    `Fokus Hari Ini sudah penuh (${FOCUS_LIMIT}/${FOCUS_LIMIT}). Pilih satu tiket untuk dikembalikan ke Antre.`,
    409,
    { limit: FOCUS_LIMIT, focused }
  );
}

export async function createTicket(input: CreateTicketInput): Promise<TicketRow> {
  const publicToken = crypto.randomBytes(24).toString("base64url");
  const bucket = input.bucket ?? "kantor";
  const { status, is_focused: isFocused } = resolveCreateStatus(input);
  const priority = input.priority ?? "normal";
  const dueAt = input.due_at ? new Date(input.due_at) : null;

  return withTransaction(async (client) => {
    if (status === "in_progress") {
      await claimFocusSlot(client, null, input.swap_out_code);
    }

    const res = await client.query<TicketRow>(
      `INSERT INTO tickets (
        title, description, bucket, status, priority, is_focused,
        requester_name, requester_contact, source, public_token, due_at, metadata, next_action, subtasks
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14::jsonb)
      RETURNING *`,
      [
        input.title.trim(),
        (input.description ?? "").trim(),
        bucket,
        status,
        priority,
        isFocused,
        (input.requester_name ?? "").trim(),
        (input.requester_contact ?? "").trim(),
        input.source,
        publicToken,
        dueAt,
        JSON.stringify(input.metadata ?? {}),
        (input.next_action ?? "").trim(),
        JSON.stringify(normalizeSubtasks(input.subtasks)),
      ]
    );

    return res.rows[0]!;
  });
}

export async function listTickets(filter: ListTicketsFilter = {}): Promise<TicketRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  if (filter.bucket) {
    conditions.push(`t.bucket = $${idx++}`);
    params.push(filter.bucket);
  }

  if (filter.status) {
    conditions.push(`t.status = $${idx++}`);
    params.push(filter.status);
  } else if (filter.statuses && filter.statuses.length > 0) {
    conditions.push(`t.status = ANY($${idx++}::ticket_status[])`);
    params.push(filter.statuses);
  } else if (!filter.include_archived) {
    conditions.push(`t.status <> 'archived'`);
  }

  if (filter.done_within_days !== undefined) {
    conditions.push(
      `(t.status <> 'done' OR t.updated_at >= NOW() - make_interval(days => $${idx++}))`
    );
    params.push(filter.done_within_days);
  }

  if (filter.priority) {
    conditions.push(`t.priority = $${idx++}`);
    params.push(filter.priority);
  }

  if (typeof filter.is_focused === "boolean") {
    conditions.push(`t.is_focused = $${idx++}`);
    params.push(filter.is_focused);
  }

  const snoozedMode = filter.snoozed ?? "exclude";
  if (snoozedMode === "exclude") {
    conditions.push(`(t.snoozed_until IS NULL OR t.snoozed_until <= NOW())`);
  } else if (snoozedMode === "only") {
    conditions.push(
      `(t.snoozed_until IS NOT NULL AND t.snoozed_until > NOW() AND t.status NOT IN ('done', 'archived'))`
    );
  }

  if (filter.q && filter.q.trim()) {
    const pattern = `%${filter.q.trim()}%`;
    conditions.push(`(
      t.ticket_code ILIKE $${idx} OR
      t.title ILIKE $${idx} OR
      t.description ILIKE $${idx} OR
      t.requester_name ILIKE $${idx} OR
      t.next_action ILIKE $${idx} OR
      t.waiting_for ILIKE $${idx} OR
      EXISTS (
        SELECT 1 FROM jsonb_array_elements(t.subtasks) s
        WHERE s->>'title' ILIKE $${idx}
      ) OR
      EXISTS (
        SELECT 1 FROM ticket_notes n
        WHERE n.ticket_id = t.id AND n.content ILIKE $${idx}
      )
    )`);
    params.push(pattern);
    idx += 1;
  }

  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 200);
  params.push(limit);

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // The Selesai tab reads best as "most recently finished first".
  const orderBy =
    filter.status === "done"
      ? "t.updated_at DESC"
      : `t.is_focused DESC,
       CASE t.priority
         WHEN 'urgent' THEN 4
         WHEN 'high' THEN 3
         WHEN 'normal' THEN 2
         ELSE 1
       END DESC,
       t.due_at ASC NULLS LAST,
       t.created_at DESC`;

  const res = await query<TicketRow>(
    `SELECT t.*
     FROM tickets t
     ${whereClause}
     ORDER BY ${orderBy}
     LIMIT $${idx}`,
    params
  );

  return res.rows;
}

export async function searchTickets(
  queryText: string,
  bucket?: TicketBucket,
  limit = 30
): Promise<TicketRow[]> {
  return listTickets({
    q: queryText,
    bucket,
    snoozed: "include",
    include_archived: true,
    limit,
  });
}

async function resolveTicketRow(
  codeOrId: string,
  client?: PoolClient,
  forUpdate = false
): Promise<TicketRow | null> {
  const trimmed = codeOrId.trim();
  if (!trimmed) return null;

  const isUuid = UUID_REGEX.test(trimmed);
  const sql = isUuid
    ? "SELECT * FROM tickets WHERE id = $1 LIMIT 1"
    : "SELECT * FROM tickets WHERE UPPER(ticket_code) = UPPER($1) LIMIT 1";
  const finalSql = forUpdate ? `${sql} FOR UPDATE` : sql;
  const res = client
    ? await client.query<TicketRow>(finalSql, [trimmed])
    : await query<TicketRow>(finalSql, [trimmed]);

  return res.rows[0] ?? null;
}

export async function getTicketByCodeOrId(codeOrId: string): Promise<TicketWithNotes | null> {
  const ticket = await resolveTicketRow(codeOrId);
  if (!ticket) return null;

  const notesRes = await query<TicketNoteRow>(
    `SELECT * FROM ticket_notes WHERE ticket_id = $1 ORDER BY created_at ASC`,
    [ticket.id]
  );

  return {
    ...ticket,
    notes: notesRes.rows,
  };
}

export async function updateTicket(
  codeOrId: string,
  patch: UpdateTicketInput
): Promise<TicketRow | null> {
  return withTransaction(async (client) => {
    // Always take the focus lock first, then the row lock, so concurrent updates
    // (dashboard + MCP agent) lock in the same order and cannot deadlock.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('ticket_focus_slots'))");
    const existing = await resolveTicketRow(codeOrId, client, true);
    if (!existing) return null;

    const snoozeDate =
      patch.snoozed_until === undefined
        ? undefined
        : patch.snoozed_until === null
          ? null
          : new Date(patch.snoozed_until);

    const resolved = resolveStatusPatch(existing, {
      status: patch.status,
      is_focused: patch.is_focused,
      snoozed_until: snoozeDate,
    });

    if (resolved.needsFocusSlot) {
      await claimFocusSlot(client, existing.id, patch.swap_out_code);
    }

    const now = new Date();
    const waiting = resolveWaitingPatch(
      existing.status,
      resolved.status,
      {
        waiting_for: patch.waiting_for,
        follow_up_at:
          patch.follow_up_at === undefined
            ? undefined
            : patch.follow_up_at === null
              ? null
              : new Date(patch.follow_up_at),
      },
      wibMorningInDays(now, FOLLOW_UP_DEFAULT_DAYS),
      now
    );

    return applyTicketUpdate(client, existing, patch, resolved, waiting);
  });
}

async function applyTicketUpdate(
  client: PoolClient,
  existing: TicketRow,
  patch: UpdateTicketInput,
  resolved: ReturnType<typeof resolveStatusPatch>,
  waiting: ResolvedWaiting
): Promise<TicketRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  const textFields = ["requester_name", "requester_contact", "next_action"] as const;
  for (const field of textFields) {
    const value = patch[field];
    if (value !== undefined) {
      sets.push(`${field} = $${idx++}`);
      params.push(value.trim());
    }
  }

  if (waiting.waiting_for !== undefined) {
    sets.push(`waiting_for = $${idx++}`);
    params.push(waiting.waiting_for);
  }
  if (waiting.waiting_since !== undefined) {
    sets.push(`waiting_since = $${idx++}`);
    params.push(waiting.waiting_since);
  }
  if (waiting.follow_up_at !== undefined) {
    sets.push(`follow_up_at = $${idx++}`);
    params.push(waiting.follow_up_at);
  }

  if (patch.title !== undefined) {
    sets.push(`title = $${idx++}`);
    params.push(patch.title.trim());
  }
  if (patch.description !== undefined) {
    sets.push(`description = $${idx++}`);
    params.push(patch.description.trim());
  }
  if (patch.bucket !== undefined) {
    sets.push(`bucket = $${idx++}`);
    params.push(patch.bucket);
  }
  if (patch.priority !== undefined) {
    sets.push(`priority = $${idx++}`);
    params.push(patch.priority);
  }

  // Status and focus are always written together (DB constraint: is_focused = status = 'in_progress').
  sets.push(`status = $${idx++}`);
  params.push(resolved.status);
  sets.push(`is_focused = $${idx++}`);
  params.push(resolved.is_focused);

  if (resolved.snoozed_until !== undefined) {
    sets.push(`snoozed_until = $${idx++}`);
    params.push(resolved.snoozed_until);
  }

  if (patch.due_at !== undefined) {
    sets.push(`due_at = $${idx++}`);
    params.push(patch.due_at === null ? null : new Date(patch.due_at));
  }

  if (patch.metadata !== undefined) {
    sets.push(`metadata = tickets.metadata || $${idx++}::jsonb`);
    params.push(JSON.stringify(patch.metadata));
  }
  if (patch.subtasks !== undefined) {
    sets.push(`subtasks = $${idx++}::jsonb`);
    params.push(JSON.stringify(normalizeSubtasks(patch.subtasks)));
  }

  const lastStop = normalizeLastStop(patch.last_stop);
  const lastStopChanged = lastStop !== undefined && lastStop !== existing.last_stop;
  if (lastStopChanged) {
    sets.push(`last_stop = $${idx++}`);
    params.push(lastStop);
    sets.push(lastStop ? `last_stop_at = NOW()` : `last_stop_at = NULL`);
  }

  sets.push(`last_touched_at = NOW()`);
  sets.push(`updated_at = NOW()`);

  params.push(existing.id);

  const res = await client.query<TicketRow>(
    `UPDATE tickets SET ${sets.join(", ")} WHERE id = $${idx} RETURNING *`,
    params
  );

  if (lastStopChanged && lastStop) {
    await client.query(
      `INSERT INTO ticket_notes (ticket_id, author_type, visibility, content)
       VALUES ($1, $2, 'internal', $3)`,
      [existing.id, patch.actor ?? "owner", lastStopNoteContent(lastStop)]
    );
  }

  return res.rows[0] ?? null;
}

export async function addNote(
  codeOrId: string,
  input: AddNoteInput
): Promise<TicketNoteRow | null> {
  const ticket = await resolveTicketRow(codeOrId);
  if (!ticket) return null;

  const visibility: NoteVisibility = input.visibility ?? "internal";

  return withTransaction(async (client) => {
    const noteRes = await client.query<TicketNoteRow>(
      `INSERT INTO ticket_notes (ticket_id, author_type, visibility, content)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [ticket.id, input.authorType, visibility, input.content.trim()]
    );

    await client.query(
      `UPDATE tickets SET last_touched_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [ticket.id]
    );

    return noteRes.rows[0]!;
  });
}

export async function setAppState(key: string, value: Record<string, unknown>): Promise<void> {
  await query(
    `INSERT INTO app_state (key, value, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
}

export async function getAppState<T = Record<string, unknown>>(
  key: string
): Promise<{ value: T; updated_at: Date } | null> {
  const res = await query<{ value: T; updated_at: Date }>(
    `SELECT value, updated_at FROM app_state WHERE key = $1 LIMIT 1`,
    [key]
  );
  return res.rows[0] ?? null;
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
  stale_tickets: TicketRow[];
  /** Waiting / On Hold tickets whose follow-up date has passed: time to chase. */
  follow_up_due_count: number;
  follow_up_due_tickets: TicketRow[];
  due_soon_tickets: TicketRow[];
  focused_tickets: TicketRow[];
  waiting_tickets: TicketRow[];
  last_owner_seen_at: string | null;
  last_mcp_agent: { name: string; seen_at: string } | null;
  focus_limit: number;
}

export async function getCatchupBrief(options?: {
  staleDaysPriority?: number;
  staleDaysNormal?: number;
}): Promise<CatchupBrief> {
  const staleDaysPriority = options?.staleDaysPriority ?? 3;
  const staleDaysNormal = options?.staleDaysNormal ?? 5;

  const countsRes = await query<{
    all_active: string;
    kantor: string;
    personal: string;
    inbox: string;
    queued: string;
    in_progress: string;
    waiting_on_them: string;
    on_hold: string;
    done: string;
    snoozed: string;
  }>(`
    SELECT
      COUNT(*) FILTER (WHERE status NOT IN ('done', 'archived') AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS all_active,
      COUNT(*) FILTER (WHERE bucket = 'kantor' AND status NOT IN ('done', 'archived') AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS kantor,
      COUNT(*) FILTER (WHERE bucket = 'personal' AND status NOT IN ('done', 'archived') AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS personal,
      COUNT(*) FILTER (WHERE status = 'inbox' AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS inbox,
      COUNT(*) FILTER (WHERE status = 'queued' AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS queued,
      COUNT(*) FILTER (WHERE status = 'in_progress' AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS in_progress,
      COUNT(*) FILTER (WHERE status = 'waiting_on_them' AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS waiting_on_them,
      COUNT(*) FILTER (WHERE status = 'on_hold' AND (snoozed_until IS NULL OR snoozed_until <= NOW())) AS on_hold,
      COUNT(*) FILTER (WHERE status = 'done') AS done,
      COUNT(*) FILTER (WHERE snoozed_until IS NOT NULL AND snoozed_until > NOW() AND status NOT IN ('done', 'archived')) AS snoozed
    FROM tickets
  `);

  // Waiting / On Hold tickets are tracked by their follow-up date instead of going "cold".
  const staleRes = await query<TicketRow>(
    `SELECT *
     FROM tickets
     WHERE status NOT IN ('done', 'archived', 'waiting_on_them', 'on_hold')
       AND (snoozed_until IS NULL OR snoozed_until <= NOW())
       AND (
         (priority IN ('high', 'urgent') AND last_touched_at < NOW() - make_interval(days => $1))
         OR
         (priority IN ('low', 'normal') AND last_touched_at < NOW() - make_interval(days => $2))
       )
     ORDER BY last_touched_at ASC
     LIMIT 20`,
    [staleDaysPriority, staleDaysNormal]
  );

  const dueSoonRes = await query<TicketRow>(
    `SELECT *
     FROM tickets
     WHERE status NOT IN ('done', 'archived')
       AND (snoozed_until IS NULL OR snoozed_until <= NOW())
       AND due_at IS NOT NULL
       AND due_at <= NOW() + INTERVAL '48 hours'
     ORDER BY due_at ASC
     LIMIT 20`
  );

  const focusedRes = await query<TicketRow>(
    `SELECT *
     FROM tickets
     WHERE status = 'in_progress'
     ORDER BY due_at ASC NULLS LAST, updated_at DESC
     LIMIT $1`,
    [FOCUS_LIMIT]
  );

  const waitingRes = await query<TicketRow>(
    `SELECT *
     FROM tickets
     WHERE status IN ('waiting_on_them', 'on_hold')
       AND (snoozed_until IS NULL OR snoozed_until <= NOW())
     ORDER BY last_touched_at ASC
     LIMIT 20`
  );

  const followUpRes = await query<TicketRow>(
    `SELECT *
     FROM tickets
     WHERE status IN ('waiting_on_them', 'on_hold')
       AND follow_up_at IS NOT NULL
       AND follow_up_at <= NOW()
       AND (snoozed_until IS NULL OR snoozed_until <= NOW())
     ORDER BY follow_up_at ASC
     LIMIT 20`
  );

  const [ownerState, mcpState] = await Promise.all([
    getAppState<{ at?: string }>("last_owner_seen"),
    getAppState<{ name?: string; at?: string }>("last_mcp_agent"),
  ]);

  const raw = countsRes.rows[0]!;
  const nowMs = Date.now();
  const overdueCount = dueSoonRes.rows.filter(
    (t) => t.due_at && new Date(t.due_at).getTime() < nowMs
  ).length;

  return {
    counts: {
      all_active: Number(raw.all_active),
      kantor: Number(raw.kantor),
      personal: Number(raw.personal),
      inbox: Number(raw.inbox),
      queued: Number(raw.queued),
      in_progress: Number(raw.in_progress),
      waiting_on_them: Number(raw.waiting_on_them),
      on_hold: Number(raw.on_hold),
      done: Number(raw.done),
      snoozed: Number(raw.snoozed),
    },
    inbox_count: Number(raw.inbox),
    due_soon_count: dueSoonRes.rows.length,
    overdue_count: overdueCount,
    stale_count: staleRes.rows.length,
    stale_tickets: staleRes.rows,
    follow_up_due_count: followUpRes.rows.length,
    follow_up_due_tickets: followUpRes.rows,
    due_soon_tickets: dueSoonRes.rows,
    focused_tickets: focusedRes.rows,
    waiting_tickets: waitingRes.rows,
    last_owner_seen_at: ownerState?.value?.at ?? ownerState?.updated_at.toISOString() ?? null,
    last_mcp_agent:
      mcpState?.value?.name && mcpState?.value?.at
        ? { name: mcpState.value.name, seen_at: mcpState.value.at }
        : null,
    focus_limit: FOCUS_LIMIT,
  };
}

export interface PublicTrackingView {
  ticket_code: string;
  title: string;
  description: string;
  status: Exclude<TicketStatus, "archived">;
  due_at: Date | null;
  created_at: Date;
  updated_at: Date;
  public_notes: Array<{
    id: string;
    author_type: NoteAuthorType;
    content: string;
    created_at: Date;
  }>;
}

export async function getPublicTrackByToken(
  token: string
): Promise<PublicTrackingView | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;

  const ticketRes = await query<TicketRow>(
    `SELECT * FROM tickets WHERE public_token = $1 AND status <> 'archived' LIMIT 1`,
    [trimmed]
  );

  const ticket = ticketRes.rows[0];
  if (!ticket) return null;

  const notesRes = await query<TicketNoteRow>(
    `SELECT id, author_type, content, created_at
     FROM ticket_notes
     WHERE ticket_id = $1 AND visibility = 'public'
     ORDER BY created_at DESC`,
    [ticket.id]
  );

  return {
    ticket_code: ticket.ticket_code,
    title: ticket.title,
    description: publicDescription(ticket),
    status: ticket.status as Exclude<TicketStatus, "archived">,
    due_at: ticket.due_at,
    created_at: ticket.created_at,
    updated_at: ticket.updated_at,
    public_notes: notesRes.rows.map((n) => ({
      id: n.id,
      author_type: n.author_type,
      content: n.content,
      created_at: n.created_at,
    })),
  };
}

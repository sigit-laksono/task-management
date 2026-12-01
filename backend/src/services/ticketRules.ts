import crypto from "node:crypto";
import type { TicketSource, TicketStatus, TicketSubtask } from "../db/types.js";

/** Maximum number of tickets in "Dikerjakan" / Fokus Hari Ini. */
export const FOCUS_LIMIT = 3;

export const DONE_TAB_DEFAULT_DAYS = 14;

export interface StatusPatch {
  status?: TicketStatus;
  is_focused?: boolean;
  /** undefined = untouched, null = clear, Date = snooze until. */
  snoozed_until?: Date | null;
}

export interface ResolvedStatus {
  status: TicketStatus;
  is_focused: boolean;
  /** undefined = leave the column untouched. */
  snoozed_until: Date | null | undefined;
  /** True when the ticket is entering "Dikerjakan" and needs a free focus slot. */
  needsFocusSlot: boolean;
}

/**
 * Single source of truth for how status, focus and snooze interact.
 *
 * Rules:
 * - "Dikerjakan" and Fokus Hari Ini are the same thing: is_focused is always status === 'in_progress'.
 * - An explicit `status` wins over `is_focused`.
 * - is_focused=true (without status) moves the ticket to in_progress.
 * - is_focused=false (without status) on an in_progress ticket moves it back to Antre (queued).
 * - Snoozing an in_progress ticket parks it in Antre and frees its slot.
 * - Moving a snoozed ticket into in_progress wakes it up (clears the snooze).
 */
export function resolveStatusPatch(
  current: { status: TicketStatus; snoozed_until: Date | null },
  patch: StatusPatch,
  now: Date = new Date()
): ResolvedStatus {
  let status: TicketStatus = current.status;
  let snoozedUntil = patch.snoozed_until;

  if (patch.status !== undefined) {
    status = patch.status;
  } else if (patch.is_focused === true) {
    status = "in_progress";
  } else if (patch.is_focused === false && current.status === "in_progress") {
    status = "queued";
  }

  const snoozingNow = snoozedUntil instanceof Date && snoozedUntil.getTime() > now.getTime();
  const stillSnoozed =
    snoozedUntil === undefined &&
    current.snoozed_until !== null &&
    current.snoozed_until.getTime() > now.getTime();

  if (status === "in_progress") {
    if (snoozingNow) {
      status = "queued";
    } else if (stillSnoozed) {
      snoozedUntil = null;
    }
  }

  return {
    status,
    is_focused: status === "in_progress",
    snoozed_until: snoozedUntil,
    needsFocusSlot: status === "in_progress" && current.status !== "in_progress",
  };
}

export const FOLLOW_UP_DEFAULT_DAYS = 3;

export interface WaitingPatch {
  waiting_for?: string;
  /** undefined = untouched, null = no follow-up. */
  follow_up_at?: Date | null;
}

export interface ResolvedWaiting {
  waiting_for: string | undefined;
  waiting_since: Date | null | undefined;
  follow_up_at: Date | null | undefined;
}

/** Statuses where the ball is outside our hands (customer or third party) and tracked via follow_up_at. */
export function isWaitingStatus(status: TicketStatus): boolean {
  return status === "waiting_on_them" || status === "on_hold";
}

/**
 * Waiting / On Hold bookkeeping. `undefined` in the result means "leave the column untouched".
 * - Entering waiting/on_hold: start the clock, default follow-up in 3 days (08:30 WIB), fresh "waiting for" text.
 * - Switching between waiting_on_them and on_hold: keep the clock running, apply edits as given.
 * - Leaving waiting/on_hold: the wait is over, clear all waiting fields.
 * - Never waiting: waiting fields are ignored.
 */
export function resolveWaitingPatch(
  currentStatus: TicketStatus,
  nextStatus: TicketStatus,
  patch: WaitingPatch,
  defaultFollowUp: Date,
  now: Date = new Date()
): ResolvedWaiting {
  const wasWaiting = isWaitingStatus(currentStatus);
  const isWaiting = isWaitingStatus(nextStatus);

  if (!wasWaiting && isWaiting) {
    return {
      waiting_for: patch.waiting_for?.trim() ?? "",
      waiting_since: now,
      follow_up_at: patch.follow_up_at !== undefined ? patch.follow_up_at : defaultFollowUp,
    };
  }
  if (wasWaiting && !isWaiting) {
    return { waiting_for: "", waiting_since: null, follow_up_at: null };
  }
  if (isWaiting) {
    return {
      waiting_for: patch.waiting_for?.trim(),
      waiting_since: undefined,
      follow_up_at: patch.follow_up_at,
    };
  }
  return { waiting_for: undefined, waiting_since: undefined, follow_up_at: undefined };
}

export interface SubtaskInput {
  id?: string;
  title: string;
  done?: boolean;
}

/**
 * Normalizes a subtask list: trims titles, drops blanks, assigns stable IDs when missing.
 */
export function normalizeSubtasks(items?: SubtaskInput[]): TicketSubtask[] {
  if (!items || items.length === 0) return [];
  const result: TicketSubtask[] = [];
  for (const item of items.slice(0, 50)) {
    const title = item.title.trim().slice(0, 160);
    if (!title) continue;
    const id = item.id?.trim() || crypto.randomUUID();
    result.push({ id, title, done: Boolean(item.done) });
  }
  return result;
}

export const LAST_STOP_MAX = 280;

/**
 * Parkir ("terakhir sampai mana?"): trims and caps the text.
 * Returns undefined when the patch does not touch it, "" to clear it.
 */
export function normalizeLastStop(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  return value.replace(/\s+/g, " ").trim().slice(0, LAST_STOP_MAX);
}

/** Internal note written each time a new parkir text is saved, so earlier stops stay in the history. */
export function lastStopNoteContent(text: string): string {
  return `Terakhir sampai mana: ${text}`;
}

/**
 * Description shown on the public tracking page.
 * Only the requester's own words from the /submit form are public. Tickets from MCP or manual capture
 * often hold pasted chats or private context, so their tracking page shows the title only.
 */
export function publicDescription(ticket: { source: TicketSource; description: string }): string {
  return ticket.source === "web_form" ? ticket.description : "";
}

/** Initial status for a newly created ticket. */
export function resolveCreateStatus(input: {
  status?: TicketStatus;
  is_focused?: boolean;
}): { status: TicketStatus; is_focused: boolean } {
  const status = input.status ?? (input.is_focused ? "in_progress" : "inbox");
  return { status, is_focused: status === "in_progress" };
}

export class TicketRuleError extends Error {
  constructor(
    public readonly code: "FOCUS_FULL" | "INVALID_SWAP",
    message: string,
    public readonly httpStatus: number,
    public readonly details: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

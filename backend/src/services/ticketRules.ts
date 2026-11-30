import type { TicketStatus } from "../db/types.js";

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

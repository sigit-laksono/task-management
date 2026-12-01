import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(iso: string | Date | null | undefined): string {
  if (!iso) return "Baru saja";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return "";

  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  const future = diffMs < 0;

  if (absSec < 60) return future ? "Sebentar lagi" : "Baru saja";
  const mins = Math.floor(absSec / 60);
  if (mins < 60) return future ? `${mins} menit lagi` : `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return future ? `${hours} jam lagi` : `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days === 1) return future ? "Besok" : "Kemarin";
  return future ? `${days} hari lagi` : `${days} hari lalu`;
}

/** The app uses one fixed timezone (WIB), independent of the browser's timezone. */
export const APP_TIMEZONE = "Asia/Jakarta";
const APP_UTC_OFFSET = "+07:00";

export function formatDateId(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: APP_TIMEZONE,
  }).format(date);
}

export function formatDateTimeId(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIMEZONE,
  }).format(date);
}

/** Calendar date (YYYY-MM-DD) of an instant, in WIB. */
export function toWibDateString(date: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: APP_TIMEZONE,
  }).format(date);
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return toWibDateString(d);
}

/** Instant for a WIB calendar date + clock time, e.g. ("2025-02-10", "08:30"). */
export function wibDateTimeIso(dateStr: string, time: string): string {
  return new Date(`${dateStr}T${time}:00${APP_UTC_OFFSET}`).toISOString();
}

function addDaysToDateString(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Waiting / On Hold: the follow-up date has passed, time to chase. */
export function isFollowUpDue(ticket: { status: string; follow_up_at: string | null }): boolean {
  return (
    (ticket.status === "waiting_on_them" || ticket.status === "on_hold") &&
    ticket.follow_up_at !== null &&
    new Date(ticket.follow_up_at).getTime() <= Date.now()
  );
}

export function isTicketStale(ticket: {
  status: string;
  priority: string;
  last_touched_at: string;
  snoozed_until: string | null;
}): boolean {
  // Waiting / On Hold uses its follow-up date instead of going cold.
  if (
    ticket.status === "done" ||
    ticket.status === "archived" ||
    ticket.status === "waiting_on_them" ||
    ticket.status === "on_hold"
  ) {
    return false;
  }
  if (ticket.snoozed_until && new Date(ticket.snoozed_until).getTime() > Date.now()) {
    return false;
  }
  const thresholdDays =
    ticket.priority === "high" || ticket.priority === "urgent" ? 3 : 5;
  const ageMs = Date.now() - new Date(ticket.last_touched_at).getTime();
  return ageMs > thresholdDays * 24 * 60 * 60 * 1000;
}

export function getStaleDays(lastTouchedIso: string): number {
  const ageMs = Date.now() - new Date(lastTouchedIso).getTime();
  return Math.max(1, Math.floor(ageMs / (24 * 60 * 60 * 1000)));
}

export function parseContactHref(contact: string): {
  href: string;
  kind: "wa" | "email" | "none";
} {
  const trimmed = contact.trim();
  if (!trimmed) return { href: "", kind: "none" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { href: `mailto:${trimmed}`, kind: "email" };
  }
  const digits = trimmed.replace(/[^\d+]/g, "");
  const numericOnly = digits.replace(/^\+/, "");
  if (/^\d{8,15}$/.test(numericOnly)) {
    const waNum = numericOnly.startsWith("0")
      ? `62${numericOnly.slice(1)}`
      : numericOnly;
    return { href: `https://wa.me/${waNum}`, kind: "wa" };
  }
  return { href: "", kind: "none" };
}

export function formatSourceLabel(
  source: "mcp" | "web_form" | "manual",
  metadata?: Record<string, unknown>
): string {
  if (source === "mcp") {
    const agentName =
      typeof metadata?.agent_name === "string" && metadata.agent_name.trim()
        ? metadata.agent_name.trim()
        : "";
    return agentName ? `MCP (${agentName})` : "MCP";
  }
  if (source === "web_form") return "Web Form";
  return "Manual";
}

export const SNOOZE_WAKE_TIME = "08:30";

/** Snooze presets wake up at 08:30 WIB. */
export function getSnoozeTargetIso(
  preset: "tomorrow_morning" | "three_days" | "next_monday",
  now: Date = new Date()
): string {
  const todayWib = toWibDateString(now);
  let days: number;
  if (preset === "tomorrow_morning") {
    days = 1;
  } else if (preset === "three_days") {
    days = 3;
  } else {
    const weekday = new Date(`${todayWib}T00:00:00Z`).getUTCDay(); // 0=Sun, 1=Mon
    days = weekday === 0 ? 1 : 8 - weekday;
  }
  return wibDateTimeIso(addDaysToDateString(todayWib, days), SNOOZE_WAKE_TIME);
}

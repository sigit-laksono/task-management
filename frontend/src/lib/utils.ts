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

export function formatDateId(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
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
  }).format(date);
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function isTicketStale(ticket: {
  status: string;
  priority: string;
  last_touched_at: string;
  snoozed_until: string | null;
}): boolean {
  if (ticket.status === "done" || ticket.status === "archived") return false;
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

export function getSnoozeTargetIso(
  preset: "tomorrow_morning" | "three_days" | "next_monday"
): string {
  const now = new Date();
  const target = new Date(now);
  if (preset === "tomorrow_morning") {
    target.setDate(target.getDate() + 1);
    target.setHours(8, 30, 0, 0);
  } else if (preset === "three_days") {
    target.setDate(target.getDate() + 3);
    target.setHours(8, 30, 0, 0);
  } else {
    const day = target.getDay(); // 0=Sun, 1=Mon
    const diff = day === 0 ? 1 : 8 - day;
    target.setDate(target.getDate() + diff);
    target.setHours(8, 30, 0, 0);
  }
  return target.toISOString();
}

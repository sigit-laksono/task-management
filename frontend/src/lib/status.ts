import type { TicketStatus } from "@/lib/api";

/**
 * Owner-facing status model: Antre, Dikerjakan, Nunggu Orang, Selesai (+ Arsip).
 * `inbox` is still stored separately so new tickets can carry a "Baru" badge inside Antre.
 */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  inbox: "Antre",
  queued: "Antre",
  in_progress: "Dikerjakan",
  waiting_on_them: "Nunggu Orang",
  done: "Selesai",
  archived: "Arsip",
};

export function isAntre(status: TicketStatus): boolean {
  return status === "inbox" || status === "queued";
}

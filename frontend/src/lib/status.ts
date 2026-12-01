import type { TicketStatus } from "@/lib/api";

/**
 * Status labels shown across Dashboard & Search.
 * Lifecycle: Baru (inbox) / Antre (queued) -> Dikerjakan (in_progress) ->
 * Menunggu Pelapor (waiting_on_them) / On Hold (on_hold) -> Selesai (done) -> Ditutup (archived).
 */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  inbox: "Baru",
  queued: "Antre",
  in_progress: "Dikerjakan",
  waiting_on_them: "Menunggu Pelapor",
  on_hold: "On Hold",
  done: "Selesai",
  archived: "Ditutup",
};

export function isAntre(status: TicketStatus): boolean {
  return status === "inbox" || status === "queued";
}

export function isWaitingStatus(status: TicketStatus): boolean {
  return status === "waiting_on_them" || status === "on_hold";
}

import type { TicketStatus } from "@/lib/api";

/**
 * Status labels shown across Dashboard & Search.
 * Lifecycle: Baru (inbox) / Antre (queued) -> Dikerjakan (in_progress) ->
 * Nunggu Orang (waiting_on_them or on_hold) -> Selesai (done) -> Ditutup (archived).
 *
 * The owner sees one "Nunggu Orang" group (ball is not in my court). The two underlying
 * statuses only say who holds the ball, which the public tracking page shows to the requester.
 */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  inbox: "Baru",
  queued: "Antre",
  in_progress: "Dikerjakan",
  waiting_on_them: "Nunggu Pelapor",
  on_hold: "Nunggu Pihak Lain",
  done: "Selesai",
  archived: "Ditutup",
};

export const WAITING_GROUP_LABEL = "Nunggu Orang";

export function isAntre(status: TicketStatus): boolean {
  return status === "inbox" || status === "queued";
}

export function isWaitingStatus(status: TicketStatus): boolean {
  return status === "waiting_on_them" || status === "on_hold";
}

/** Who holds the ball for a Nunggu Orang ticket. */
export function waitingPartyLabel(status: TicketStatus): string {
  return status === "on_hold" ? "Pihak lain" : "Pelapor";
}

import { Bookmark } from "lucide-react";
import type { Ticket } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";

/** Parkir on a card: where the owner stopped last time, so resuming starts from that spot. */
export function LastStopLine({
  ticket,
  compact = false,
}: {
  ticket: Pick<Ticket, "status" | "last_stop" | "last_stop_at">;
  compact?: boolean;
}) {
  if (!ticket.last_stop || ticket.status === "done" || ticket.status === "archived") return null;
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-foreground",
        compact ? "text-[12px]" : "text-[13px]"
      )}
    >
      <Bookmark
        size={compact ? 13 : 14}
        className="shrink-0 mt-0.5 text-primary"
        aria-hidden="true"
      />
      <span className={cn("leading-snug", compact && "line-clamp-2")}>
        <span className="font-semibold">Terakhir:</span> {ticket.last_stop}
        {ticket.last_stop_at && (
          <span className="text-muted-foreground">
            {" "}
            · {formatRelativeTime(ticket.last_stop_at).toLowerCase()}
          </span>
        )}
      </span>
    </p>
  );
}

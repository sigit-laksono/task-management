import { GripVertical, Hourglass, ListChecks } from "lucide-react";
import { useMemo, useState } from "react";
import { LastStopLine } from "@/components/LastStopLine";
import { Badge } from "@/components/ui";
import type { Ticket } from "@/lib/api";
import {
  isAntre,
  isWaitingStatus,
  STATUS_LABEL,
  WAITING_GROUP_LABEL,
  waitingPartyLabel,
} from "@/lib/status";
import {
  cn,
  formatDateTimeId,
  formatRelativeTime,
  formatSourceLabel,
  getStaleDays,
  isFollowUpDue,
  isTicketStale,
} from "@/lib/utils";

export type KanbanColumnId = "antre" | "in_progress" | "nunggu" | "done";

interface ColumnDef {
  id: KanbanColumnId;
  title: string;
  dotClass: string;
}

const COLUMNS: ColumnDef[] = [
  { id: "antre", title: "Antre", dotClass: "bg-muted-foreground" },
  { id: "in_progress", title: "Dikerjakan", dotClass: "bg-primary" },
  { id: "nunggu", title: WAITING_GROUP_LABEL, dotClass: "bg-warning-foreground" },
  { id: "done", title: "Selesai (14 hari)", dotClass: "bg-soft-foreground" },
];

function ticketColumn(ticket: Ticket): KanbanColumnId | null {
  if (isAntre(ticket.status)) return "antre";
  if (ticket.status === "in_progress") return "in_progress";
  if (isWaitingStatus(ticket.status)) return "nunggu";
  if (ticket.status === "done") return "done";
  return null;
}

function KanbanCard({
  ticket,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  ticket: Ticket;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
}) {
  const isNew = ticket.status === "inbox";
  const isDone = ticket.status === "done";
  const stale = isTicketStale(ticket);
  const followUpDue = isFollowUpDue(ticket);
  const isOverdue = Boolean(
    !isDone && ticket.due_at && new Date(ticket.due_at).getTime() < Date.now()
  );
  const subtasks = ticket.subtasks ?? [];
  const doneSubtasks = subtasks.filter((s) => s.done).length;
  const nextSubtask = subtasks.find((s) => !s.done);

  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ticket.ticket_code);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "group bg-card text-foreground border border-border rounded-xl p-3.5 shadow-sm hover:border-primary transition-all cursor-grab active:cursor-grabbing select-none",
        dragging && "opacity-45 scale-[0.98]"
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Buka detail ${ticket.ticket_code}: ${ticket.title}`}
        className="w-full text-left flex flex-col gap-2.5 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
            {ticket.ticket_code}
          </span>
          {isNew && (
            <Badge variant="highlight" className="px-2 py-0 text-[11px]">
              Baru
            </Badge>
          )}
          {(ticket.priority === "urgent" || ticket.priority === "high") && !isDone && (
            <Badge
              variant={ticket.priority === "urgent" ? "destructive" : "warning"}
              className="px-2 py-0 text-[11px] uppercase"
            >
              {ticket.priority}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Badge variant="secondary" className="px-2 py-0 text-[11px]">
            {ticket.bucket === "kantor" ? "Kantor" : "Personal"}
          </Badge>
          <GripVertical
            size={14}
            className="text-muted-foreground/50 group-hover:text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </div>

      <h3 className="text-[14px] font-semibold leading-snug line-clamp-2">{ticket.title}</h3>

      {isWaitingStatus(ticket.status) ? (
        <p className="flex items-start gap-1.5 text-[12px] text-muted-foreground leading-snug">
          <Hourglass size={13} className="shrink-0 mt-0.5 text-warning-foreground" aria-hidden="true" />
          <span className="line-clamp-2">
            <span className="font-semibold text-foreground">
              {waitingPartyLabel(ticket.status)}:
            </span>{" "}
            {ticket.waiting_for || "nunggu balasan"}
            {ticket.follow_up_at && ` · ${formatDateTimeId(ticket.follow_up_at)}`}
          </span>
        </p>
      ) : subtasks.length > 0 ? (
        <p className="flex items-start gap-1.5 text-[12px] text-muted-foreground leading-snug">
          <ListChecks size={13} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
          <span className="line-clamp-2">
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {doneSubtasks}/{subtasks.length}
            </span>{" "}
            {nextSubtask ? nextSubtask.title : "Semua sub-task selesai"}
          </span>
        </p>
      ) : ticket.next_action ? (
        <p className="flex items-start gap-1.5 text-[12px] text-muted-foreground leading-snug">
          <ListChecks size={13} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
          <span className="line-clamp-2">{ticket.next_action}</span>
        </p>
      ) : null}

      <LastStopLine ticket={ticket} compact />

      {(followUpDue || isOverdue || stale) && (
        <div className="flex flex-wrap items-center gap-1">
          {followUpDue && (
            <Badge variant="highlight" className="px-2 py-0 text-[11px]">
              Saatnya follow-up
            </Badge>
          )}
          {isOverdue && (
            <Badge variant="destructive" className="px-2 py-0 text-[11px]">
              Overdue
            </Badge>
          )}
          {!followUpDue && !isOverdue && stale && (
            <Badge variant="highlight-soft" className="px-2 py-0 text-[11px]">
              Dingin {getStaleDays(ticket.last_touched_at)} hari
            </Badge>
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70 text-[11px] text-muted-foreground w-full">
        <span className="truncate">{ticket.requester_name || "Diri Sendiri"}</span>
        <span className="font-mono shrink-0">
          {ticket.due_at
            ? `Due ${formatRelativeTime(ticket.due_at)}`
            : formatSourceLabel(ticket.source, ticket.metadata)}
        </span>
      </div>
      </button>
    </article>
  );
}

/**
 * 4-column Kanban view matching the owner's status model (Antre, Dikerjakan, Nunggu Orang, Selesai).
 * Dragging between columns delegates to `onMoveTicket` so existing rules
 * (3-slot Fokus limit swap and the Nunggu Orang dialog) still apply.
 */
export function KanbanBoard({
  tickets,
  totalFocusCount,
  focusLimit,
  isSearching,
  onOpenTicket,
  onMoveTicket,
}: {
  tickets: Ticket[];
  totalFocusCount: number;
  focusLimit: number;
  isSearching: boolean;
  onOpenTicket: (code: string) => void;
  onMoveTicket: (ticket: Ticket, targetColumn: KanbanColumnId) => void;
}) {
  const [draggingCode, setDraggingCode] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);

  const grouped = useMemo(() => {
    const map: Record<KanbanColumnId, Ticket[]> = {
      antre: [],
      in_progress: [],
      nunggu: [],
      done: [],
    };
    const archived: Ticket[] = [];

    for (const t of tickets) {
      const col = ticketColumn(t);
      if (col) {
        map[col].push(t);
      } else if (t.status === "archived") {
        archived.push(t);
      }
    }

    map.antre.sort((a, b) => Number(b.status === "inbox") - Number(a.status === "inbox"));
    return { map, archived };
  }, [tickets]);

  const draggingTicket = useMemo(
    () => (draggingCode ? tickets.find((t) => t.ticket_code === draggingCode) ?? null : null),
    [draggingCode, tickets]
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:gap-4 lg:overflow-x-auto lg:pb-4 gap-4 items-start">
        {COLUMNS.map((col) => {
          const items = grouped.map[col.id];
          const sourceCol = draggingTicket ? ticketColumn(draggingTicket) : null;
          const canDrop = Boolean(draggingTicket && sourceCol !== col.id);
          const isOver = dragOverCol === col.id && canDrop;

          return (
            <section
              key={col.id}
              aria-label={`Kolom ${col.title}`}
              onDragOver={(e) => {
                if (!canDrop) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverCol !== col.id) setDragOverCol(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverCol((curr) => (curr === col.id ? null : curr));
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                const code = e.dataTransfer.getData("text/plain") || draggingCode;
                setDraggingCode(null);
                if (!code) return;
                const dropped = tickets.find((t) => t.ticket_code === code);
                if (!dropped || ticketColumn(dropped) === col.id) return;
                onMoveTicket(dropped, col.id);
              }}
              className={cn(
                "lg:min-w-[220px] lg:flex-1 rounded-2xl bg-surface/80 border border-border p-3 flex flex-col gap-3 transition-colors",
                isOver && "ring-2 ring-primary bg-primary/5 border-primary"
              )}
            >
              <header className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn("w-2 h-2 rounded-full shrink-0", col.dotClass)} aria-hidden="true" />
                  <h3 className="text-[13px] font-semibold truncate">{col.title}</h3>
                </div>
                {col.id === "in_progress" ? (
                  <Badge
                    variant={totalFocusCount >= focusLimit ? "highlight" : "soft"}
                    className="font-mono text-[11px] px-2 py-0"
                    title={`Total Fokus Hari Ini: ${totalFocusCount} dari ${focusLimit}`}
                  >
                    {totalFocusCount}/{focusLimit}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="font-mono text-[11px] px-2 py-0">
                    {items.length}
                  </Badge>
                )}
              </header>

              <div className="flex flex-col gap-2.5 min-h-[120px]">
                {items.length === 0 ? (
                  <div
                    className={cn(
                      "flex-1 min-h-[120px] rounded-xl border border-dashed border-border/80 flex items-center justify-center p-4 text-center text-[12px] text-muted-foreground",
                      isOver && "border-primary text-primary font-medium"
                    )}
                  >
                    {isOver ? `Pindah ke ${col.title}` : "Belum ada tiket"}
                  </div>
                ) : (
                  items.map((t) => (
                    <KanbanCard
                      key={t.id}
                      ticket={t}
                      dragging={draggingCode === t.ticket_code}
                      onDragStart={() => setDraggingCode(t.ticket_code)}
                      onDragEnd={() => {
                        setDraggingCode(null);
                        setDragOverCol(null);
                      }}
                      onOpen={() => onOpenTicket(t.ticket_code)}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {isSearching && grouped.archived.length > 0 && (
        <section className="rounded-2xl bg-surface/60 border border-border p-4 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <Badge variant="outline">{STATUS_LABEL.archived}</Badge>
            <span className="text-[12px] text-muted-foreground">
              {grouped.archived.length} tiket ditutup cocok dengan pencarian
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {grouped.archived.map((t) => (
              <KanbanCard
                key={t.id}
                ticket={t}
                dragging={false}
                onDragStart={() => {}}
                onDragEnd={() => {}}
                onOpen={() => onOpenTicket(t.ticket_code)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

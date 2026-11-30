import { useEffect, useState, type FormEvent } from "react";
import { Button, Modal } from "@/components/ui";
import type { Ticket } from "@/lib/api";
import { cn, getSnoozeTargetIso } from "@/lib/utils";

type FollowUpChoice = "tomorrow" | "three_days" | "next_monday" | "none";

const CHOICES: Array<{ key: FollowUpChoice; label: string }> = [
  { key: "tomorrow", label: "Besok" },
  { key: "three_days", label: "3 hari" },
  { key: "next_monday", label: "Senin depan" },
  { key: "none", label: "Tanpa follow-up" },
];

export interface WaitingResult {
  waiting_for: string;
  follow_up_at: string | null;
}

function followUpIso(choice: FollowUpChoice): string | null {
  if (choice === "none") return null;
  return getSnoozeTargetIso(
    choice === "tomorrow" ? "tomorrow_morning" : choice === "three_days" ? "three_days" : "next_monday"
  );
}

/**
 * Asked when a ticket moves to Nunggu Orang: what are we waiting for, and when to chase.
 * Both are optional; Enter confirms with the defaults (follow-up in 3 days).
 */
export function WaitingDialog({
  ticket,
  onConfirm,
  onClose,
}: {
  ticket: Ticket | null;
  onConfirm: (ticket: Ticket, result: WaitingResult) => void;
  onClose: () => void;
}) {
  const [waitingFor, setWaitingFor] = useState("");
  const [choice, setChoice] = useState<FollowUpChoice>("three_days");

  useEffect(() => {
    if (ticket) {
      setWaitingFor("");
      setChoice("three_days");
    }
  }, [ticket]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    onConfirm(ticket, { waiting_for: waitingFor.trim(), follow_up_at: followUpIso(choice) });
    onClose();
  }

  return (
    <Modal
      open={Boolean(ticket)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Pindah ke Nunggu Orang"
      maxWidthClass="max-w-md"
    >
      {ticket && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <p className="text-[13px] text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">{ticket.ticket_code}</span>{" "}
            {ticket.title}
          </p>

          <div className="flex flex-col gap-1">
            <label htmlFor="waiting-for" className="text-[12px] font-semibold text-muted-foreground">
              Nunggu apa, dari siapa? (opsional)
            </label>
            <input
              id="waiting-for"
              type="text"
              autoFocus
              maxLength={160}
              value={waitingFor}
              onChange={(e) => setWaitingFor(e.target.value)}
              placeholder={`Contoh: akses console dari ${ticket.requester_name || "klien"}`}
              className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-muted-foreground">
              Ingatkan untuk follow-up
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CHOICES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setChoice(c.key)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors",
                    choice === c.key
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground hover:bg-accent"
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-muted-foreground">Jam 08:30 WIB.</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="ink">
              Pindahkan
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

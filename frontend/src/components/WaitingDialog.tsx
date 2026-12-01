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

export type WaitingStatus = "waiting_on_them" | "on_hold";

const WAITING_MODES: Array<{ key: WaitingStatus; label: string; hint: string }> = [
  { key: "waiting_on_them", label: "Pelapor", hint: "Butuh jawaban atau konfirmasi pengirim" },
  { key: "on_hold", label: "Pihak lain", hint: "Tim lain, vendor, atau approval" },
];

export interface WaitingResult {
  status: WaitingStatus;
  waiting_for: string;
  follow_up_at: string | null;
  /** Parkir, only asked when the ticket was being worked on. Absent when left unchanged. */
  last_stop?: string;
}

function followUpIso(choice: FollowUpChoice): string | null {
  if (choice === "none") return null;
  return getSnoozeTargetIso(
    choice === "tomorrow" ? "tomorrow_morning" : choice === "three_days" ? "three_days" : "next_monday"
  );
}

/**
 * Asked when a ticket moves to Nunggu Orang: who holds the ball, what we are waiting for, and when to chase.
 * Everything is optional; Enter confirms with the defaults (Pelapor, follow-up in 3 days).
 * When the ticket leaves Fokus, it also asks where the owner stopped (parkir).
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
  const [status, setStatus] = useState<WaitingStatus>("waiting_on_them");
  const [waitingFor, setWaitingFor] = useState("");
  const [choice, setChoice] = useState<FollowUpChoice>("three_days");
  const [lastStop, setLastStop] = useState("");
  const askLastStop = ticket?.status === "in_progress";

  useEffect(() => {
    if (ticket) {
      setStatus("waiting_on_them");
      setWaitingFor("");
      setChoice("three_days");
      setLastStop(ticket.last_stop ?? "");
    }
  }, [ticket]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    const nextStop = lastStop.trim();
    onConfirm(ticket, {
      status,
      waiting_for: waitingFor.trim(),
      follow_up_at: followUpIso(choice),
      ...(askLastStop && nextStop !== (ticket.last_stop ?? "").trim() ? { last_stop: nextStop } : {}),
    });
    onClose();
  }

  return (
    <Modal
      open={Boolean(ticket)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Pindahkan ke Nunggu Orang"
      maxWidthClass="max-w-md"
    >
      {ticket && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <p className="text-[13px] text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">{ticket.ticket_code}</span>{" "}
            {ticket.title}
          </p>

          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-muted-foreground">
              Bolanya di siapa?
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Bolanya di siapa">
              {WAITING_MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={status === m.key}
                  onClick={() => setStatus(m.key)}
                  className={cn(
                    "min-h-11 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    status === m.key
                      ? "bg-primary/10 border-primary text-foreground"
                      : "bg-surface border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div className="text-[12px] font-semibold leading-tight">{m.label}</div>
                  <div className="text-[11px] opacity-80 leading-tight mt-0.5">{m.hint}</div>
                </button>
              ))}
            </div>
          </div>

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
              placeholder={
                status === "on_hold"
                  ? "Contoh: tunggu tim network / approval vendor"
                  : `Contoh: akses console dari ${ticket.requester_name || "pelapor"}`
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {askLastStop && (
            <div className="flex flex-col gap-1">
              <label htmlFor="waiting-last-stop" className="text-[12px] font-semibold text-muted-foreground">
                Terakhir sampai mana? (opsional)
              </label>
              <input
                id="waiting-last-stop"
                type="text"
                maxLength={280}
                value={lastStop}
                onChange={(e) => setLastStop(e.target.value)}
                placeholder="Contoh: draft sudah dikirim, tinggal revisi bagian biaya"
                className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-muted-foreground">
              Ingatkan untuk follow-up
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jadwal pengingat follow-up">
              {CHOICES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={choice === c.key}
                  onClick={() => setChoice(c.key)}
                  className={cn(
                    "min-h-11 md:min-h-0 px-3.5 py-2 md:py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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

import { useEffect, useState, type FormEvent } from "react";
import { Button, Modal } from "@/components/ui";
import type { Ticket } from "@/lib/api";

/**
 * Asked when a ticket leaves Fokus back to Antre: one optional line of where the owner stopped.
 * Enter confirms; leaving it unchanged skips saving.
 */
export function ParkDialog({
  ticket,
  onConfirm,
  onClose,
}: {
  ticket: Ticket | null;
  /** `lastStop` is undefined when the text was left unchanged. */
  onConfirm: (ticket: Ticket, lastStop: string | undefined) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");

  useEffect(() => {
    if (ticket) setText(ticket.last_stop ?? "");
  }, [ticket]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    const next = text.trim();
    onConfirm(ticket, next === (ticket.last_stop ?? "").trim() ? undefined : next);
    onClose();
  }

  return (
    <Modal
      open={Boolean(ticket)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Lepas dari Fokus"
      maxWidthClass="max-w-md"
    >
      {ticket && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <p className="text-[13px] text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">{ticket.ticket_code}</span>{" "}
            {ticket.title}
          </p>

          <div className="flex flex-col gap-1">
            <label htmlFor="park-last-stop" className="text-[12px] font-semibold text-muted-foreground">
              Terakhir sampai mana? (opsional)
            </label>
            <input
              id="park-last-stop"
              type="text"
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              maxLength={280}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Contoh: CPU sudah, RAM tinggal 2 node pool. Lanjut sheet baris 14"
              className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-[11px] text-muted-foreground">
              Tampil di kartu saat kamu kembali ke tiket ini. Enter untuk simpan.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="ink">
              Lepas ke Antre
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

import { ArrowDownToLine } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { Button, Modal } from "@/components/ui";
import { ApiError, type Ticket } from "@/lib/api";

export interface FocusSwapRequest {
  focused: Ticket[];
  /** Short label for what wants to enter Fokus, e.g. "REQ-012" or "tiket baru". */
  incomingLabel: string;
  /** Re-runs the original action with the chosen ticket swapped back to Antre. */
  retry: (swapOutCode: string) => Promise<void>;
}

export function FocusSwapDialog({
  request,
  onClose,
}: {
  request: FocusSwapRequest | null;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [busyCode, setBusyCode] = useState<string | null>(null);

  async function choose(code: string) {
    if (!request) return;
    setBusyCode(code);
    try {
      await request.retry(code);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal mengganti fokus.");
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <Modal
      open={Boolean(request)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Fokus Hari Ini sudah penuh"
      maxWidthClass="max-w-md"
    >
      {request && (
        <div className="flex flex-col gap-4">
          <p className="text-[14px] text-muted-foreground">
            Slot Fokus sudah {request.focused.length}/{request.focused.length}. Pilih satu yang
            dikembalikan ke <strong className="text-foreground">Antre</strong> supaya{" "}
            <strong className="text-foreground">{request.incomingLabel}</strong> bisa masuk.
          </p>

          <div className="flex flex-col gap-2">
            {request.focused.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={busyCode !== null}
                onClick={() => choose(t.ticket_code)}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-surface border border-border text-left hover:border-primary transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                <span className="flex flex-col min-w-0">
                  <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
                    {t.ticket_code}
                  </span>
                  <span className="text-[14px] font-semibold leading-snug truncate">{t.title}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground shrink-0">
                  <ArrowDownToLine size={14} aria-hidden="true" />
                  {busyCode === t.ticket_code ? "..." : "Ke Antre"}
                </span>
              </button>
            ))}
          </div>

          <div className="flex justify-end pt-2 border-t border-border">
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal, biarkan seperti ini
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

import { useState, type FormEvent } from "react";
import type { FocusSwapRequest } from "@/components/FocusSwapDialog";
import { useToast } from "@/components/Toast";
import { Button, Modal, PillSwitch } from "@/components/ui";
import {
  api,
  ApiError,
  getFocusFullTickets,
  type Ticket,
  type TicketBucket,
  type TicketPriority,
} from "@/lib/api";
import { cn } from "@/lib/utils";

export function QuickCaptureModal({
  open,
  onOpenChange,
  defaultBucket = "kantor",
  onCreated,
  onFocusFull,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultBucket?: TicketBucket;
  onCreated: (ticket: Ticket) => void;
  onFocusFull: (request: FocusSwapRequest) => void;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [raw, setRaw] = useState("");
  const [requester, setRequester] = useState("");
  const [bucket, setBucket] = useState<TicketBucket>(defaultBucket);
  const [priority, setPriority] = useState<TicketPriority>("normal");
  const [isFocused, setIsFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function create(swapOutCode?: string) {
    const res = await api.owner.createTicket({
      title: title.trim(),
      description: raw.trim(),
      requester_name: requester.trim(),
      bucket,
      priority,
      is_focused: isFocused,
      ...(swapOutCode ? { swap_out_code: swapOutCode } : {}),
    });
    setTitle("");
    setRaw("");
    setRequester("");
    setPriority("normal");
    setIsFocused(false);
    onOpenChange(false);
    onCreated(res.ticket);
    showToast(
      isFocused
        ? `${res.ticket.ticket_code} masuk Fokus Hari Ini!${swapOutCode ? ` ${swapOutCode} kembali ke Antre.` : ""}`
        : `${res.ticket.ticket_code} masuk ke Antre!`
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await create();
    } catch (err) {
      const focused = getFocusFullTickets(err);
      if (focused) {
        onFocusFull({ focused, incomingLabel: "tiket baru ini", retry: create });
      } else {
        showToast(err instanceof ApiError ? err.message : "Gagal menyimpan tiket.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Quick Capture"
      mobileBottomSheet
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="qc-title" className="text-[12px] font-semibold text-muted-foreground">
            Ringkasan 1 Baris
          </label>
          <input
            id="qc-title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Sizing EKS cluster untuk klien fintech"
            className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="qc-raw" className="text-[12px] font-semibold text-muted-foreground">
            Paste Chat WA / Catatan Mentah
          </label>
          <textarea
            id="qc-raw"
            rows={3}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="Tempel potongan chat WA atau voice note transcript di sini..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="qc-requester"
              className="text-[12px] font-semibold text-muted-foreground"
            >
              Pengirim
            </label>
            <input
              id="qc-requester"
              type="text"
              value={requester}
              onChange={(e) => setRequester(e.target.value)}
              placeholder="Nama klien / rekan"
              className="w-full px-3.5 py-2 rounded-lg bg-surface border border-input text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-muted-foreground">Kategori</span>
            <div className="flex items-center gap-1.5 pt-0.5">
              {(["kantor", "personal"] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={bucket === b}
                  onClick={() => setBucket(b)}
                  className={cn(
                    "min-h-11 md:min-h-0 px-4 py-2 md:py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    bucket === b
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground hover:bg-accent"
                  )}
                >
                  {b === "kantor" ? "Kantor" : "Personal"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5" role="group" aria-label="Prioritas">
            {(["normal", "high", "urgent"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={priority === p}
                onClick={() => setPriority(p)}
                className={cn(
                  "min-h-11 md:min-h-0 px-3.5 py-2 md:px-3 md:py-1 rounded-full text-[12px] font-semibold cursor-pointer capitalize active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  priority === p
                    ? p === "urgent"
                      ? "bg-destructive text-destructive-foreground"
                      : p === "high"
                        ? "bg-highlight text-highlight-foreground"
                        : "bg-accent text-accent-foreground border border-border"
                    : "bg-secondary text-secondary-foreground"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <PillSwitch
            id="qc-focus-switch"
            checked={isFocused}
            onCheckedChange={setIsFocused}
            label="Langsung kerjakan (Fokus)"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" variant="ink" disabled={submitting}>
            {submitting ? "Menyimpan..." : "Simpan Tiket"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

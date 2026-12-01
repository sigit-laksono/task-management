import {
  Archive,
  ArrowDownToLine,
  Bookmark,
  Check,
  ExternalLink,
  Hourglass,
  Link2,
  ListChecks,
  Play,
  Plus,
  User,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { FocusSwapRequest } from "@/components/FocusSwapDialog";
import { InlineEdit } from "@/components/InlineEdit";
import { SnoozeMenu } from "@/components/SnoozeMenu";
import { useToast } from "@/components/Toast";
import { Badge, Button, Modal, PillSelect } from "@/components/ui";
import { STATUS_LABEL, isWaitingStatus } from "@/lib/status";
import {
  api,
  ApiError,
  buildUndoPatch,
  getFocusFullTickets,
  type NoteVisibility,
  type TicketBucket,
  type TicketPriority,
  type TicketStatus,
  type TicketWithNotes,
} from "@/lib/api";
import {
  cn,
  formatDateTimeId,
  formatRelativeTime,
  formatSourceLabel,
  isFollowUpDue,
  parseContactHref,
  toDateInputValue,
} from "@/lib/utils";

const STATUS_OPTIONS: Array<{ value: TicketStatus; label: string }> = [
  { value: "inbox", label: STATUS_LABEL.inbox },
  { value: "queued", label: STATUS_LABEL.queued },
  { value: "in_progress", label: `${STATUS_LABEL.in_progress} (Fokus)` },
  { value: "waiting_on_them", label: STATUS_LABEL.waiting_on_them },
  { value: "on_hold", label: STATUS_LABEL.on_hold },
  { value: "done", label: STATUS_LABEL.done },
  { value: "archived", label: STATUS_LABEL.archived },
];

const BUCKET_OPTIONS: Array<{ value: TicketBucket; label: string }> = [
  { value: "kantor", label: "Kantor" },
  { value: "personal", label: "Personal" },
];

const PRIORITY_OPTIONS: Array<{ value: TicketPriority; label: string }> = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export function TicketDetailModal({
  ticketCode,
  onClose,
  onChanged,
  onFocusFull,
}: {
  ticketCode: string | null;
  onClose: () => void;
  onChanged: () => void;
  onFocusFull: (request: FocusSwapRequest) => void;
}) {
  const { showToast } = useToast();
  const [ticket, setTicket] = useState<TicketWithNotes | null>(null);
  const [loading, setLoading] = useState(false);
  const [noteVis, setNoteVis] = useState<NoteVisibility>("internal");
  const [noteText, setNoteText] = useState("");
  const [noteFormOpen, setNoteFormOpen] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [newSubtask, setNewSubtask] = useState("");

  useEffect(() => {
    if (!ticketCode) {
      setTicket(null);
      return;
    }
    setLoading(true);
    setNoteVis("internal"); // Always lock back to internal on open
    setNoteText("");
    setNoteFormOpen(false);
    setNewSubtask("");
    api.owner
      .getTicket(ticketCode)
      .then((res) => {
        setTicket(res.ticket);
        // Opening a new ticket counts as having seen it: drop the "Baru" badge.
        if (res.ticket.status === "inbox") {
          api.owner
            .updateTicket(res.ticket.ticket_code, { status: "queued" })
            .then((upd) => {
              setTicket((prev) => (prev ? { ...prev, ...upd.ticket } : null));
              onChanged();
            })
            .catch(() => {});
        }
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "Gagal memuat tiket.");
        onClose();
      })
      .finally(() => setLoading(false));
  }, [ticketCode, onClose, showToast]);

  async function patchTicket(
    patch: Parameters<typeof api.owner.updateTicket>[1],
    toastMsg: string
  ) {
    if (!ticket) return;
    const code = ticket.ticket_code;
    const run = async (swapOutCode?: string) => {
      const res = await api.owner.updateTicket(
        code,
        swapOutCode ? { ...patch, swap_out_code: swapOutCode } : patch
      );
      setTicket((prev) => (prev ? { ...prev, ...res.ticket } : null));
      onChanged();
      showToast(swapOutCode ? `${toastMsg} ${swapOutCode} kembali ke Antre.` : toastMsg);
    };
    try {
      await run();
    } catch (err) {
      const focused = getFocusFullTickets(err);
      if (focused) {
        onFocusFull({ focused, incomingLabel: code, retry: run });
      } else {
        showToast(err instanceof ApiError ? err.message : "Gagal memperbarui tiket.");
      }
    }
  }

  /** Parkir: saving a new value also writes a history note on the server, so reload the notes. */
  async function saveLastStop(last_stop: string) {
    if (!ticket) return;
    await patchTicket({ last_stop }, last_stop ? "Posisi terakhir tersimpan." : "Posisi terakhir dihapus.");
    if (!last_stop) return;
    const code = ticket.ticket_code;
    api.owner
      .getTicket(code)
      .then((res) =>
        setTicket((prev) => (prev && prev.ticket_code === code ? res.ticket : prev))
      )
      .catch(() => {});
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!ticket || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const res = await api.owner.addNote(ticket.ticket_code, {
        content: noteText.trim(),
        visibility: noteVis,
      });
      setTicket((prev) =>
        prev ? { ...prev, notes: [...prev.notes, res.note] } : null
      );
      setNoteText("");
      setNoteFormOpen(false);
      onChanged();
      showToast(
        noteVis === "internal"
          ? "Catatan internal disimpan."
          : "Update publik ditambahkan."
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal menambah catatan.");
    } finally {
      setSavingNote(false);
    }
  }

  /** Archive closes the dialog, so the toast's "Batalkan" is clickable right away. */
  async function archiveWithUndo() {
    if (!ticket) return;
    const before = ticket;
    const code = before.ticket_code;
    onClose();
    try {
      await api.owner.updateTicket(code, { status: "archived" });
      onChanged();
      const undoPatch = buildUndoPatch(before, { status: "archived" });
      const restore = async (swapOutCode?: string) => {
        await api.owner.updateTicket(
          code,
          swapOutCode ? { ...undoPatch, swap_out_code: swapOutCode } : undoPatch
        );
        onChanged();
        showToast(`${code} dikembalikan.`);
      };
      showToast(`${code} diarsipkan.`, {
        label: "Batalkan",
        onClick: () => {
          restore().catch((err) => {
            const focused = getFocusFullTickets(err);
            if (focused) onFocusFull({ focused, incomingLabel: code, retry: restore });
            else showToast(err instanceof ApiError ? err.message : "Gagal mengembalikan tiket.");
          });
        },
      });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal mengarsipkan tiket.");
    }
  }

  function copyTrackingLink() {
    if (!ticket) return;
    const url = `${window.location.origin}/t/${ticket.public_token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast(`Link tracking ${ticket.ticket_code} disalin!`);
  }

  const internalNotes = ticket?.notes.filter((n) => n.visibility === "internal") ?? [];
  const publicNotes = ticket?.notes.filter((n) => n.visibility === "public") ?? [];
  const contactLink = ticket ? parseContactHref(ticket.requester_contact) : { href: "", kind: "none" as const };
  const isSnoozed = Boolean(
    ticket?.snoozed_until && new Date(ticket.snoozed_until).getTime() > Date.now()
  );

  return (
    <Modal
      open={Boolean(ticketCode)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={ticket?.ticket_code ?? "Detail Tiket"}
      maxWidthClass="max-w-2xl"
      mobileBottomSheet
      headerLeft={
        ticket && (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
                {ticket.ticket_code}
              </span>
              <Badge variant="info" className="font-mono">
                {formatSourceLabel(ticket.source, ticket.metadata)}
              </Badge>
              {isSnoozed && (
                <Badge variant="warning">
                  Snoozed s/d {formatDateTimeId(ticket.snoozed_until)}
                </Badge>
              )}
            </div>
            <InlineEdit
              value={ticket.title}
              ariaLabel="Judul tiket"
              placeholder="Judul tiket"
              maxLength={250}
              onSave={(title) => {
                if (title) void patchTicket({ title }, "Judul disimpan.");
              }}
              className="text-[20px] font-semibold tracking-[-0.02em] leading-snug"
              inputClassName="text-[18px] font-semibold"
            />
          </div>
        )
      }
    >
      {loading || !ticket ? (
        <div className="flex flex-col gap-3 py-4 animate-pulse">
          <div className="h-8 w-full rounded-xl bg-muted" />
          <div className="h-24 w-full rounded-xl bg-muted" />
          <div className="h-32 w-full rounded-xl bg-muted" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Editable Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <PillSelect
              ariaLabel="Ubah status tiket"
              value={ticket.status}
              options={STATUS_OPTIONS}
              onValueChange={(status) =>
                patchTicket({ status }, `Status: ${STATUS_LABEL[status]}.`)
              }
            />
            <PillSelect
              ariaLabel="Ubah kategori"
              value={ticket.bucket}
              options={BUCKET_OPTIONS}
              onValueChange={(bucket) =>
                patchTicket({ bucket }, `Kategori -> ${bucket === "kantor" ? "Kantor" : "Personal"}`)
              }
            />
            <PillSelect
              ariaLabel="Ubah prioritas"
              value={ticket.priority}
              options={PRIORITY_OPTIONS}
              onValueChange={(priority) => patchTicket({ priority }, `Prioritas -> ${priority}`)}
            />
            <label
              htmlFor="detail-due-date"
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground"
            >
              <span>Target</span>
              <input
                id="detail-due-date"
                type="date"
                value={toDateInputValue(ticket.due_at)}
                onChange={(e) =>
                  patchTicket(
                    // Send the plain date; the server turns it into 23:59 WIB of that day.
                    { due_at: e.target.value || null },
                    e.target.value ? "Deadline diperbarui." : "Deadline dihapus."
                  )
                }
                className="min-h-11 md:min-h-0 px-3 py-1 rounded-lg bg-secondary text-secondary-foreground border border-input font-mono text-[12px] focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {ticket.status === "in_progress" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  patchTicket({ status: "queued" }, `${ticket.ticket_code} kembali ke Antre.`)
                }
              >
                <ArrowDownToLine size={14} aria-hidden="true" />
                Lepas dari Fokus
              </Button>
            ) : ticket.status !== "done" && ticket.status !== "archived" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() =>
                  patchTicket(
                    { status: "in_progress" },
                    `${ticket.ticket_code} masuk Fokus Hari Ini.`
                  )
                }
              >
                <Play size={14} aria-hidden="true" />
                Kerjakan Sekarang
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <SnoozeMenu
                buttonSize="md"
                isSnoozed={isSnoozed}
                onSnooze={(snoozedUntil) =>
                  patchTicket(
                    { snoozed_until: snoozedUntil },
                    snoozedUntil ? "Tiket di-snooze." : "Snooze dibuka."
                  )
                }
              />
              {ticket.status !== "archived" && (
                <Button type="button" variant="ghost" size="sm" onClick={archiveWithUndo}>
                  <Archive size={14} aria-hidden="true" />
                  Arsipkan
                </Button>
              )}
            </div>
          </div>

          {/* Parkir: where the owner stopped last time */}
          {ticket.status !== "done" && ticket.status !== "archived" && (
            <div className="flex flex-col gap-1 px-4 py-3 rounded-xl bg-surface border border-border">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
                <Bookmark size={14} aria-hidden="true" />
                Terakhir sampai mana
                {ticket.last_stop_at && (
                  <span className="font-normal">
                    · {formatRelativeTime(ticket.last_stop_at).toLowerCase()}
                  </span>
                )}
              </span>
              <InlineEdit
                value={ticket.last_stop ?? ""}
                ariaLabel="Terakhir sampai mana"
                placeholder="Belum dicatat. Klik untuk tulis posisi terakhir."
                maxLength={280}
                onSave={saveLastStop}
                className="text-[14px] font-medium"
                inputClassName="text-[14px]"
              />
            </div>
          )}

          {/* Context: the first thing to read when coming back to this ticket */}
          {isWaitingStatus(ticket.status) ? (
            <div className="flex flex-col gap-2 px-4 py-3 rounded-xl bg-warning/40 border border-border">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
                <Hourglass size={14} aria-hidden="true" />
                <span>
                  {STATUS_LABEL[ticket.status]}
                  {ticket.waiting_since &&
                    ` · sejak ${formatRelativeTime(ticket.waiting_since).toLowerCase()}`}
                </span>
                {isFollowUpDue(ticket) && <Badge variant="highlight">Saatnya follow-up</Badge>}
              </div>
              <InlineEdit
                value={ticket.waiting_for}
                ariaLabel="Nunggu apa"
                placeholder="Nunggu apa, dari siapa? Klik untuk isi."
                maxLength={160}
                onSave={(waiting_for) => patchTicket({ waiting_for }, "Tersimpan.")}
                className="text-[14px] font-medium"
                inputClassName="text-[14px]"
              />
              <label className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                Follow-up
                <input
                  type="date"
                  aria-label="Tanggal follow-up"
                  value={toDateInputValue(ticket.follow_up_at)}
                  onChange={(e) =>
                    patchTicket(
                      // Plain date: the server turns it into 08:30 WIB of that day.
                      { follow_up_at: e.target.value || null },
                      e.target.value ? "Follow-up diatur." : "Follow-up dihapus."
                    )
                  }
                  className="min-h-11 md:min-h-0 px-3 py-1 rounded-lg bg-card text-foreground font-mono text-[12px] border border-input focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <span>jam 08:30 WIB</span>
              </label>
            </div>
          ) : (
            (() => {
              const subtasks = ticket.subtasks ?? [];
              const doneCount = subtasks.filter((s) => s.done).length;

              function makeSubtaskId() {
                return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                  ? crypto.randomUUID()
                  : `st-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              }

              function handleAddSubtask(e: FormEvent) {
                e.preventDefault();
                const title = newSubtask.trim();
                if (!title) return;
                setNewSubtask("");
                patchTicket(
                  { subtasks: [...subtasks, { id: makeSubtaskId(), title, done: false }] },
                  "Sub-task ditambahkan."
                );
              }

              return (
                <div className="flex flex-col gap-2.5 px-4 py-3 rounded-xl bg-soft/40 border border-border">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
                      <ListChecks size={14} aria-hidden="true" />
                      Sub-task
                    </span>
                    {subtasks.length > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                        {doneCount}/{subtasks.length} selesai
                      </span>
                    )}
                  </div>

                  {subtasks.length > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      {subtasks.map((st) => (
                        <li
                          key={st.id}
                          className="group flex items-center gap-2 rounded-lg px-2 py-1 bg-card/70 border border-border/60"
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={st.done}
                            aria-label={st.done ? `Buka lagi ${st.title}` : `Selesaikan ${st.title}`}
                            onClick={() => {
                              const next = subtasks.map((item) =>
                                item.id === st.id ? { ...item, done: !item.done } : item
                              );
                              patchTicket({ subtasks: next }, st.done ? "Sub-task dibuka lagi." : "Sub-task selesai.");
                            }}
                            className="w-11 h-11 md:w-5 md:h-5 -ml-2.5 md:ml-0 rounded-lg flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span
                              className={cn(
                                "w-4 h-4 rounded flex items-center justify-center border transition-colors",
                                st.done
                                  ? "bg-primary border-primary text-primary-foreground"
                                  : "bg-card border-input hover:border-primary"
                              )}
                            >
                              {st.done && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                            </span>
                          </button>

                          <div className="flex-1 min-w-0">
                            <InlineEdit
                              value={st.title}
                              ariaLabel={`Edit sub-task ${st.title}`}
                              placeholder="Nama sub-task..."
                              maxLength={160}
                              onSave={(title) => {
                                const trimmed = title.trim();
                                if (!trimmed) return;
                                const next = subtasks.map((item) =>
                                  item.id === st.id ? { ...item, title: trimmed } : item
                                );
                                patchTicket({ subtasks: next }, "Sub-task diperbarui.");
                              }}
                              className={cn(
                                "text-[13px] font-medium py-0.5",
                                st.done && "line-through text-muted-foreground"
                              )}
                              inputClassName="text-[13px]"
                            />
                          </div>

                          <button
                            type="button"
                            aria-label={`Hapus sub-task ${st.title}`}
                            onClick={() => {
                              const next = subtasks.filter((item) => item.id !== st.id);
                              patchTicket({ subtasks: next }, "Sub-task dihapus.");
                            }}
                            className="w-11 h-11 md:w-7 md:h-7 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={160}
                      value={newSubtask}
                      onChange={(e) => setNewSubtask(e.target.value)}
                      placeholder="+ Tambah sub-task... (tekan Enter)"
                      aria-label="Tambah sub-task baru"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-card border border-input text-foreground placeholder:text-muted-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    {newSubtask.trim() && (
                      <Button type="submit" variant="secondary" size="sm">
                        Tambah
                      </Button>
                    )}
                  </form>
                </div>
              );
            })()
          )}

          {/* Requester & Tracking Link */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-surface border border-border">
            <div className="flex items-center gap-2 text-[13px] flex-wrap min-w-0">
              <User size={16} className="text-muted-foreground shrink-0" aria-hidden="true" />
              <div className="min-w-[120px]">
                <InlineEdit
                  value={ticket.requester_name}
                  ariaLabel="Nama pengirim"
                  placeholder="Internal / Manual"
                  maxLength={120}
                  onSave={(requester_name) => patchTicket({ requester_name }, "Pengirim disimpan.")}
                  className="font-medium"
                  inputClassName="text-[13px] py-1"
                />
              </div>
              <span className="text-muted-foreground">·</span>
              <div className="min-w-[140px]">
                <InlineEdit
                  value={ticket.requester_contact}
                  ariaLabel="Kontak pengirim"
                  placeholder="Tambah WA / email"
                  maxLength={160}
                  onSave={(requester_contact) =>
                    patchTicket({ requester_contact }, "Kontak disimpan.")
                  }
                  className="font-mono text-[12px]"
                  inputClassName="text-[12px] py-1 font-mono"
                />
              </div>
              {contactLink.kind !== "none" && (
                <a
                  href={contactLink.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline text-[12px] font-semibold"
                >
                  {contactLink.kind === "wa" ? "Buka WA" : "Kirim email"}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </div>

            <Button type="button" variant="soft" size="sm" onClick={copyTrackingLink}>
              <Link2 size={14} aria-hidden="true" />
              Salin Link Tracking (/t/...)
            </Button>
          </div>

          {/* Raw Description */}
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-muted-foreground">
              Deskripsi Mentah
            </span>
            <InlineEdit
              value={ticket.description}
              ariaLabel="Deskripsi"
              placeholder="Belum ada deskripsi. Klik untuk tempel chat atau catatan."
              multiline
              maxLength={8000}
              onSave={(description) => patchTicket({ description }, "Deskripsi disimpan.")}
              className="text-[14px] leading-relaxed"
              inputClassName="text-[13px]"
            />
          </div>

          {/* Dual Note Zones */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Internal Notes (Card inset) */}
            <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">Internal Notes</span>
                <Badge variant="outline">Hanya Anda &amp; AI Agent</Badge>
              </div>
              <div className="flex flex-col gap-2">
                {internalNotes.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">
                    Belum ada catatan internal.
                  </p>
                ) : (
                  internalNotes.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-lg bg-card border border-border flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span>{n.author_type === "mcp_agent" ? "AI Agent" : "Owner"}</span>
                        <span>{formatDateTimeId(n.created_at)}</span>
                      </div>
                      <p className="text-[13px] text-foreground whitespace-pre-wrap">
                        {n.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Public Updates */}
            <div className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">Public Updates</span>
                <Badge variant="soft">Terlihat di /t/:token</Badge>
              </div>
              <div className="flex flex-col gap-2">
                {publicNotes.length === 0 ? (
                  <p className="text-[13px] text-muted-foreground">
                    Belum ada update publik untuk pengirim.
                  </p>
                ) : (
                  publicNotes.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-lg bg-soft/40 border border-border flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span>{n.author_type === "mcp_agent" ? "AI Agent" : "Owner"}</span>
                        <span>{formatDateTimeId(n.created_at)}</span>
                      </div>
                      <p className="text-[13px] text-foreground whitespace-pre-wrap">
                        {n.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Add Note Form (Optional / Collapsible, Default Locked to Internal) */}
          {!noteFormOpen ? (
            <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
              <span className="text-[12px] text-muted-foreground">
                Perlu catat konteks atau kirim update ke pengirim?
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setNoteFormOpen(true)}
              >
                <Plus size={14} aria-hidden="true" />
                Tambah Catatan
              </Button>
            </div>
          ) : (
            <form onSubmit={handleAddNote} className="flex flex-col gap-2.5 pt-3 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-muted-foreground">
                  Tambah Catatan Baru (Opsional)
                </span>
                <div className="inline-flex rounded-full p-0.5 bg-secondary" role="group" aria-label="Visibilitas catatan">
                  <button
                    type="button"
                    aria-pressed={noteVis === "internal"}
                    onClick={() => setNoteVis("internal")}
                    className={cn(
                      "min-h-11 md:min-h-0 px-4 md:px-3.5 py-2 md:py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      noteVis === "internal"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground"
                    )}
                  >
                    Internal
                  </button>
                  <button
                    type="button"
                    aria-pressed={noteVis === "public"}
                    onClick={() => setNoteVis("public")}
                    className={cn(
                      "min-h-11 md:min-h-0 px-4 md:px-3.5 py-2 md:py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      noteVis === "public"
                        ? "bg-soft text-soft-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    Public
                  </button>
                </div>
              </div>

              <textarea
                required
                autoFocus
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={
                  noteVis === "internal"
                    ? "Tulis catatan internal (aman dari klien). Bisa tempel chat WA..."
                    : "Tulis update publik (terlihat di halaman /t/:token)..."
                }
                className={cn(
                  "w-full px-4 py-2.5 rounded-xl bg-surface border text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring resize-y",
                  noteVis === "public" ? "border-soft-foreground/40" : "border-input"
                )}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">Ctrl+Enter untuk simpan</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setNoteText("");
                      setNoteFormOpen(false);
                    }}
                  >
                    Batal
                  </Button>
                  <Button type="submit" variant="primary" disabled={savingNote}>
                    {savingNote
                      ? "..."
                      : noteVis === "public"
                        ? "Kirim Update Publik"
                        : "Simpan Catatan"}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}

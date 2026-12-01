import { AlertCircle, Calendar, Clock, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert, Badge, BrandMark, Button } from "@/components/ui";
import { api, ApiError, type PublicTrackingData } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { cn, formatDateId, formatDateTimeId, formatRelativeTime } from "@/lib/utils";

const STATUS_META: Record<
  PublicTrackingData["status"],
  {
    label: string;
    badgeVariant: "highlight" | "secondary" | "primary" | "warning" | "soft";
    stepIndex: number; // 0..3
    progressWidth: string;
    step3Label?: string;
    hint?: string;
  }
> = {
  inbox: {
    label: "Baru Diterima",
    badgeVariant: "highlight",
    stepIndex: 0,
    progressWidth: "w-1/4",
  },
  queued: {
    label: "Masuk Antrean",
    badgeVariant: "secondary",
    stepIndex: 1,
    progressWidth: "w-2/4",
  },
  in_progress: {
    label: "Sedang Dikerjakan",
    badgeVariant: "primary",
    stepIndex: 2,
    progressWidth: "w-3/4",
  },
  waiting_on_them: {
    label: "Menunggu Konfirmasi Anda",
    badgeVariant: "warning",
    stepIndex: 2,
    progressWidth: "w-3/4",
    step3Label: "Menunggu Anda",
    hint: "Kami membutuhkan konfirmasi atau informasi tambahan dari Anda agar proses dapat dilanjutkan.",
  },
  on_hold: {
    label: "On Hold · Menunggu Pihak Lain",
    badgeVariant: "highlight",
    stepIndex: 2,
    progressWidth: "w-3/4",
    step3Label: "On Hold",
    hint: "Request sedang tertahan sementara karena menunggu tindak lanjut dari tim terkait atau pihak ketiga.",
  },
  done: {
    label: "Selesai",
    badgeVariant: "soft",
    stepIndex: 3,
    progressWidth: "w-full",
  },
};

const STEPS = ["Diterima", "Antrean", "Dikerjakan", "Selesai"];

export function PublicTrackPage() {
  const { token } = useParams<{ token: string }>();
  const { theme, toggleTheme } = useTheme();
  const [data, setData] = useState<PublicTrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setError(null);
    api.public
      .track(token)
      .then((res) => setData(res))
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : "Gagal memuat status tiket."
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  const statusMeta = data ? STATUS_META[data.status] : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="w-full px-4 md:px-8 py-4 flex items-center justify-between max-w-4xl mx-auto">
        <div className="flex items-center gap-2.5">
          <BrandMark size="md" ringColor="border-background" />
          <div className="flex flex-col">
            <span className="text-[13px] font-semibold leading-tight">
              Personal Ticket &amp; Opty Radar
            </span>
            <span className="text-[12px] text-muted-foreground">
              Status Tracking Publik
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Ganti tema tampilan"
          className="w-11 h-11 md:w-9 md:h-9 rounded-full bg-card border border-border text-foreground flex items-center justify-center hover:bg-accent active:opacity-80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <article className="w-full max-w-2xl bg-card text-foreground border border-border rounded-2xl p-6 md:p-8 shadow-panel flex flex-col gap-6">
          {loading ? (
            <div className="flex flex-col gap-4 animate-pulse">
              <div className="h-5 w-24 rounded-full bg-muted" />
              <div className="h-7 w-3/4 rounded-lg bg-muted" />
              <div className="h-20 w-full rounded-xl bg-muted" />
            </div>
          ) : error || !data || !statusMeta ? (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <Alert variant="destructive" className="w-full justify-center">
                <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                <span className="text-[13px]">
                  {error || "Tiket tidak ditemukan atau link tidak valid."}
                </span>
              </Alert>
              <Link to="/submit">
                <Button variant="secondary">Buat Request Baru</Button>
              </Link>
            </div>
          ) : (
            <>
              <header className="flex flex-col gap-2 pb-4 border-b border-border">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[13px] font-semibold text-muted-foreground tabular-nums">
                    {data.ticket_code}
                  </span>
                  <Badge variant={statusMeta.badgeVariant} className="px-3 py-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                    {statusMeta.label}
                  </Badge>
                </div>

                <h1 className="text-[20px] font-semibold tracking-[-0.02em] leading-snug">
                  {data.title}
                </h1>

                <div className="flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground">
                  {data.due_at && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={15} aria-hidden="true" />
                      Target:{" "}
                      <strong className="font-semibold text-foreground">
                        {formatDateId(data.due_at)}
                      </strong>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={15} aria-hidden="true" />
                    Diperbarui {formatRelativeTime(data.updated_at)}
                  </span>
                </div>
              </header>

              <section aria-label="Tahapan pengerjaan" className="flex flex-col gap-2">
                <div className="w-full h-2 rounded-full bg-secondary overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      data.status === "waiting_on_them" || data.status === "on_hold"
                        ? "bg-highlight"
                        : "bg-primary",
                      statusMeta.progressWidth
                    )}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1 text-center">
                  {STEPS.map((label, idx) => (
                    <span
                      key={label}
                      className={cn(
                        "text-[12px] font-semibold",
                        idx < statusMeta.stepIndex
                          ? "text-primary"
                          : idx === statusMeta.stepIndex
                            ? "text-foreground"
                            : "text-muted-foreground"
                      )}
                    >
                      {idx === 2 && statusMeta.step3Label ? statusMeta.step3Label : label}
                    </span>
                  ))}
                </div>
                {statusMeta.hint && (
                  <p className="mt-1 px-3 py-2 rounded-lg bg-warning/30 border border-border text-[12px] text-foreground">
                    {statusMeta.hint}
                  </p>
                )}
              </section>

              <section className="p-4 rounded-xl bg-surface border border-border flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-muted-foreground">
                  Ringkasan Request
                </span>
                <p className="text-[14px] text-foreground whitespace-pre-wrap leading-relaxed">
                  {data.description || data.title}
                </p>
              </section>

              <section aria-labelledby="updates-heading" className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 id="updates-heading" className="text-[15px] font-semibold">
                    Update dari Pemilik
                  </h2>
                  <Badge variant="soft">Publik</Badge>
                </div>

                {data.public_notes.length === 0 ? (
                  <div className="p-4 rounded-xl bg-surface border border-border text-[13px] text-muted-foreground">
                    Request sudah diterima dan masuk antrean pemantauan. Update progres akan
                    muncul di sini.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {data.public_notes.map((note) => (
                      <div
                        key={note.id}
                        className="p-4 rounded-xl bg-card border border-border flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-primary">
                            {note.author_type === "owner" ? "Pemilik" : "Asisten AI"}
                          </span>
                          <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                            {formatDateTimeId(note.created_at)}
                          </span>
                        </div>
                        <p className="text-[14px] text-foreground whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </article>
      </main>
    </div>
  );
}

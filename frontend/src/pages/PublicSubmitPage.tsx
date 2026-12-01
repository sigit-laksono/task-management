import { AlertCircle, CheckCircle2, Copy, Moon, Sun } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@/components/Toast";
import { Alert, BrandMark, Button } from "@/components/ui";
import { api, ApiError, type TicketBucket } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function PublicSubmitPage() {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [bucket, setBucket] = useState<TicketBucket>("kantor");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [created, setCreated] = useState<{
    ticket_code: string;
    public_token: string;
    tracking_url: string;
  } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.public.submitTicket({
        requester_name: name,
        requester_contact: contact,
        bucket,
        description,
        due_at: dueAt || null,
        website,
      });
      const localTrackingUrl = `${window.location.origin}/t/${res.public_token}`;
      setCreated({
        ...res,
        tracking_url: localTrackingUrl,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengirim request.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopy() {
    if (!created) return;
    navigator.clipboard?.writeText(created.tracking_url).catch(() => {});
    showToast("Link status disalin!");
  }

  function handleReset() {
    setCreated(null);
    setName("");
    setContact("");
    setBucket("kantor");
    setDescription("");
    setDueAt("");
    setError(null);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="w-full px-4 md:px-8 py-4 flex items-center justify-between max-w-4xl mx-auto">
        <div className="flex items-center gap-2.5">
          <BrandMark size="md" ringColor="border-background" />
          <div className="flex flex-col">
            <span className="text-[13px] font-semibold leading-tight">
              Personal Ticket &amp; Opty Radar
            </span>
            <span className="font-mono text-[12px] text-muted-foreground">/submit</span>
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
        <article className="w-full max-w-xl bg-card text-foreground border border-border rounded-2xl p-6 md:p-8 shadow-panel">
          {!created ? (
            <div className="flex flex-col gap-6">
              <header className="flex flex-col gap-1">
                <h1 className="text-[28px] font-bold tracking-[-0.03em] leading-tight">
                  Ada yang bisa dibantu?
                </h1>
                <p className="text-[14px] text-muted-foreground leading-relaxed">
                  Isi singkat saja tanpa perlu login. Setelah dikirim, Anda langsung mendapat
                  link untuk memantau progresnya.
                </p>
              </header>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                  <span className="text-[13px]">{error}</span>
                </Alert>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="req-name" className="text-[13px] font-semibold">
                      Nama Anda
                    </label>
                    <input
                      id="req-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Pak Hendra"
                      className="w-full px-4 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="req-contact" className="text-[13px] font-semibold">
                      Kontak WA / Email
                    </label>
                    <input
                      id="req-contact"
                      type="text"
                      required
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="0812-xxxx / email"
                      className="w-full px-4 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-semibold">Kategori</span>
                  <div className="flex items-center gap-2" role="group" aria-label="Kategori">
                    {(["kantor", "personal"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={bucket === cat}
                        onClick={() => setBucket(cat)}
                        className={cn(
                          "min-h-11 md:min-h-0 px-4 py-2 md:py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          bucket === cat
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground hover:bg-accent"
                        )}
                      >
                        {cat === "kantor" ? "Kantor" : "Personal"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="req-desc" className="text-[13px] font-semibold">
                    Detail Request
                  </label>
                  <textarea
                    id="req-desc"
                    rows={4}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ceritakan konteks singkatnya (misal: butuh sizing AWS untuk 4 microservice, atau review arsitektur sebelum meeting Jumat)..."
                    className="w-full px-4 py-2.5 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="flex flex-col gap-1.5 sm:max-w-xs">
                  <label htmlFor="req-due" className="text-[13px] font-semibold">
                    Butuh kapan?{" "}
                    <span className="font-normal text-muted-foreground">(opsional)</span>
                  </label>
                  <input
                    id="req-due"
                    type="date"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg bg-surface border border-input text-foreground font-mono text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-[13px] text-muted-foreground">
                    Tanpa spam · Masuk langsung ke Radar
                  </span>
                  <Button type="submit" variant="ink" size="lg" disabled={submitting}>
                    {submitting ? "Mengirim..." : "Kirim Request"}
                  </Button>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex flex-col gap-6 dens-pop-in">
              <Alert variant="soft" className="px-5 py-4">
                <CheckCircle2 size={22} className="shrink-0" aria-hidden="true" />
                <div className="flex flex-col">
                  <strong className="text-[13px] font-semibold">Request tercatat!</strong>
                  <span className="text-[13px]">
                    Tiket Anda sudah masuk ke radar dan siap ditinjau.
                  </span>
                </div>
              </Alert>

              <div className="p-6 rounded-2xl bg-surface border border-border flex flex-col items-center text-center gap-2">
                <span className="text-[12px] font-semibold text-muted-foreground">
                  Kode Tiket Anda
                </span>
                <span className="font-mono text-[28px] font-bold text-primary tabular-nums">
                  {created.ticket_code}
                </span>
                <p className="text-[13px] text-muted-foreground max-w-sm">
                  Simpan link tracking rahasia di bawah ini untuk melihat update progres tanpa
                  perlu menagih lewat chat.
                </p>
                <Link
                  to={`/t/${created.public_token}`}
                  className="font-mono text-[12px] text-primary underline underline-offset-4 break-all mt-1"
                >
                  {created.tracking_url}
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                <Button type="button" variant="primary" size="lg" onClick={handleCopy}>
                  <Copy size={16} aria-hidden="true" />
                  Salin Link Status
                </Button>
                <Button type="button" variant="secondary" size="lg" onClick={handleReset}>
                  Kirim Request Lain
                </Button>
              </div>
            </div>
          )}
        </article>
      </main>
    </div>
  );
}

import {
  CheckCircle2,
  LayoutDashboard,
  Link2,
  ListTodo,
  LogOut,
  Moon,
  Plus,
  PlusCircle,
  Radar,
  Search,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { QuickCaptureModal } from "@/components/QuickCaptureModal";
import { SnoozeMenu } from "@/components/SnoozeMenu";
import { TicketDetailModal } from "@/components/TicketDetailModal";
import { useToast } from "@/components/Toast";
import { Alert, Badge, BrandMark, Button } from "@/components/ui";
import {
  api,
  ApiError,
  type CatchupBrief,
  type Ticket,
  type TicketBucket,
} from "@/lib/api";
import { useTheme } from "@/lib/theme";
import {
  cn,
  formatDateTimeId,
  formatRelativeTime,
  formatSourceLabel,
  getStaleDays,
  isTicketStale,
} from "@/lib/utils";

type BucketFilter = "all" | TicketBucket;
type TriageTab = "inbox" | "queued" | "waiting_on_them" | "done" | "snoozed";

export function DashboardPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [catchup, setCatchup] = useState<CatchupBrief | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [snoozedTickets, setSnoozedTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeBucket, setActiveBucket] = useState<BucketFilter>("all");
  const [activeTab, setActiveTab] = useState<TriageTab>("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [detailCode, setDetailCode] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const firstFetchDoneRef = useRef(false);

  const refreshData = useCallback(async () => {
    const isFirst = !firstFetchDoneRef.current;
    firstFetchDoneRef.current = true;
    try {
      const [brief, activeRes, snoozedRes] = await Promise.all([
        api.owner.getCatchup(isFirst),
        api.owner.listTickets({ snoozed: "exclude", limit: 200 }),
        api.owner.listTickets({ snoozed: "only", limit: 100 }),
      ]);
      setCatchup(brief);
      setTickets(activeRes.tickets);
      setSnoozedTickets(snoozedRes.tickets);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      showToast(err instanceof ApiError ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [navigate, showToast]);

  useEffect(() => {
    api.auth
      .me()
      .then((res) => {
        if (!res.authenticated) {
          navigate("/login", { replace: true });
          return;
        }
        setCheckingAuth(false);
        refreshData();
      })
      .catch(() => navigate("/login", { replace: true }));
  }, [navigate, refreshData]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickCaptureOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogout() {
    await api.auth.logout().catch(() => {});
    navigate("/login", { replace: true });
  }

  function copyPublicFormUrl() {
    const url = `${window.location.origin}/submit`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast("Link Public Form (/submit) disalin!");
  }

  async function quickPatch(
    code: string,
    patch: Parameters<typeof api.owner.updateTicket>[1],
    toastMsg: string
  ) {
    try {
      await api.owner.updateTicket(code, patch);
      showToast(toastMsg);
      await refreshData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal memperbarui tiket.");
    }
  }

  const filteredActive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      const matchBucket = activeBucket === "all" || t.bucket === activeBucket;
      const matchQuery =
        !q ||
        t.ticket_code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.requester_name.toLowerCase().includes(q);
      return matchBucket && matchQuery;
    });
  }, [tickets, activeBucket, searchQuery]);

  const filteredSnoozed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snoozedTickets.filter((t) => {
      const matchBucket = activeBucket === "all" || t.bucket === activeBucket;
      const matchQuery =
        !q ||
        t.ticket_code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.requester_name.toLowerCase().includes(q);
      return matchBucket && matchQuery;
    });
  }, [snoozedTickets, activeBucket, searchQuery]);

  const focusItems = useMemo(
    () => filteredActive.filter((t) => t.is_focused && t.status !== "done").slice(0, 5),
    [filteredActive]
  );

  const tabCounts = useMemo(
    () => ({
      inbox: filteredActive.filter((t) => t.status === "inbox").length,
      queued: filteredActive.filter((t) => t.status === "queued").length,
      waiting_on_them: filteredActive.filter((t) => t.status === "waiting_on_them").length,
      done: filteredActive.filter((t) => t.status === "done").length,
      snoozed: filteredSnoozed.length,
    }),
    [filteredActive, filteredSnoozed]
  );

  const triageItems = useMemo(() => {
    if (activeTab === "snoozed") return filteredSnoozed;
    return filteredActive.filter((t) => t.status === activeTab);
  }, [activeTab, filteredActive, filteredSnoozed]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-[14px]">
        Memuat workspace...
      </div>
    );
  }

  const lastCheckedText = catchup?.last_owner_seen_at
    ? `Terakhir cek ${formatRelativeTime(catchup.last_owner_seen_at).toLowerCase()}`
    : "Sesi aktif pertama";

  const hasAlerts =
    (catchup?.inbox_count ?? 0) > 0 ||
    (catchup?.stale_count ?? 0) > 0 ||
    (catchup?.due_soon_count ?? 0) > 0;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-foreground pb-24 md:pb-0">
      {/* MOBILE STICKY NAVBAR (< md) */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-card border-b border-border">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" ringColor="border-card" />
          <div className="flex flex-col">
            <span className="text-[13px] font-semibold leading-tight">Opty Radar</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {catchup?.last_owner_seen_at
                ? `Cek ${formatRelativeTime(catchup.last_owner_seen_at).toLowerCase()}`
                : "Siap triage"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={copyPublicFormUrl}
            aria-label="Salin link form publik"
            className="w-9 h-9 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center cursor-pointer"
          >
            <Link2 size={17} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ganti tema"
            className="w-9 h-9 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center cursor-pointer"
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar"
            className="w-9 h-9 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center cursor-pointer"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* 1. DARK INK RAIL (Desktop >= md) */}
      <nav
        aria-label="Navigasi utama"
        className="hidden md:flex flex-col items-center justify-between w-16 shrink-0 min-h-screen sticky top-0 max-h-screen py-6 bg-rail text-rail-foreground"
      >
        <div className="flex flex-col items-center gap-6">
          <BrandMark size="md" ringColor="border-rail" />

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveBucket("all");
                setActiveTab("inbox");
              }}
              title="Radar Utama"
              aria-label="Radar Utama"
              className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center cursor-pointer"
            >
              <LayoutDashboard size={19} />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("inbox")}
              title="Meja Triage"
              aria-label="Meja Triage"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ListTodo size={19} />
            </button>
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              title="Quick Capture (Ctrl+K)"
              aria-label="Quick Capture"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <PlusCircle size={19} />
            </button>
            <button
              type="button"
              onClick={copyPublicFormUrl}
              title="Salin Link Public Form (/submit)"
              aria-label="Salin Link Public Form"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Link2 size={19} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          title="Ganti Tema Terang / Gelap"
          aria-label="Ganti Tema Terang atau Gelap"
          className="w-10 h-10 rounded-full text-rail-foreground/75 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
        >
          {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        </button>
      </nav>

      {/* 2. SIDEBAR KATEGORI & RADAR CEPAT (Desktop >= md) */}
      <aside
        aria-label="Filter kategori dan radar"
        className="hidden md:flex flex-col justify-between w-60 shrink-0 min-h-screen sticky top-0 max-h-screen p-6 bg-sidebar text-sidebar-foreground border-r border-sidebar-border"
      >
        <div className="flex flex-col gap-8">
          <div>
            <p className="font-mono text-[12px] text-muted-foreground uppercase tracking-wider mb-2">
              Kategori
            </p>
            <div className="flex flex-col gap-1">
              {(
                [
                  {
                    key: "all" as const,
                    label: "Semua",
                    dot: "bg-primary",
                    count: catchup?.counts.all_active ?? filteredActive.length,
                  },
                  {
                    key: "kantor" as const,
                    label: "Kantor",
                    dot: "bg-info",
                    count: catchup?.counts.kantor ?? 0,
                  },
                  {
                    key: "personal" as const,
                    label: "Personal",
                    dot: "bg-muted-foreground",
                    count: catchup?.counts.personal ?? 0,
                  },
                ]
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveBucket(item.key)}
                  className={cn(
                    "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer",
                    activeBucket === item.key
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span className={cn("w-2 h-2 rounded-full", item.dot)} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[12px] tabular-nums">{item.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="font-mono text-[12px] text-muted-foreground uppercase tracking-wider mb-2">
              Radar Cepat
            </p>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("waiting_on_them")}
                className={cn(
                  "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer",
                  activeTab === "waiting_on_them"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span>Waiting on Them</span>
                <span className="font-mono text-[12px] px-1.5 py-0.5 rounded-full bg-warning text-warning-foreground tabular-nums">
                  {catchup?.counts.waiting_on_them ?? tabCounts.waiting_on_them}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("snoozed")}
                className={cn(
                  "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer",
                  activeTab === "snoozed"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span>Snoozed</span>
                <span className="font-mono text-[12px] px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground tabular-nums">
                  {catchup?.counts.snoozed ?? tabCounts.snoozed}
                </span>
              </button>
            </div>
          </div>

          {/* Agent-Agnostic MCP Status Card */}
          <div className="p-4 rounded-2xl bg-surface border border-border flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand" aria-hidden="true" />
              <span className="font-mono text-[12px] font-semibold text-foreground">
                MCP Streamable
              </span>
            </div>
            <p className="text-[12px] text-muted-foreground leading-snug">
              Endpoint <span className="font-mono">/mcp</span> aktif
              {catchup?.last_mcp_agent
                ? ` · Terakhir: ${catchup.last_mcp_agent.name} (${formatRelativeTime(catchup.last_mcp_agent.seen_at).toLowerCase()})`
                : " · Siap dihubungkan ke AI Agent"}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-sidebar-border flex items-center justify-between">
          <span className="text-[13px] text-muted-foreground">Single Owner</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* 3. MAIN CANVAS */}
      <main className="flex-1 min-w-0 p-4 md:p-8">
        <div className="max-w-5xl mx-auto flex flex-col gap-7">
          {/* TOP HEADER + SEARCH + QUICK CAPTURE */}
          <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-[28px] font-bold tracking-[-0.035em] leading-tight">
                Selamat datang kembali
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {lastCheckedText} · Mode anti-overwhelm aktif
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-72">
                <Search
                  size={16}
                  className="text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari REQ / nama / catatan..."
                  aria-label="Cari tiket"
                  className="w-full pl-9 pr-14 py-2 rounded-full bg-card border border-input text-foreground placeholder:text-muted-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground font-mono text-[11px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  Ctrl K
                </kbd>
              </div>

              <Button
                type="button"
                variant="ink"
                size="md"
                onClick={() => setQuickCaptureOpen(true)}
                className="hidden md:inline-flex"
              >
                <Plus size={17} aria-hidden="true" />
                Quick Capture
              </Button>
            </div>
          </header>

          {/* MOBILE BUCKET PILLS (< md) */}
          <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                {
                  key: "all" as const,
                  label: `Semua (${catchup?.counts.all_active ?? filteredActive.length})`,
                },
                {
                  key: "kantor" as const,
                  label: `Kantor (${catchup?.counts.kantor ?? 0})`,
                },
                {
                  key: "personal" as const,
                  label: `Personal (${catchup?.counts.personal ?? 0})`,
                },
              ]
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveBucket(item.key)}
                className={cn(
                  "px-4 py-1.5 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-colors",
                  activeBucket === item.key
                    ? "bg-foreground text-card"
                    : "bg-card border border-border text-foreground"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* AFTER-HYPERFOCUS CATCH-UP BANNER */}
          {hasAlerts ? (
            <Alert
              variant="highlight"
              className="flex-col sm:flex-row sm:items-center justify-between px-6 py-4"
            >
              <div className="flex items-start sm:items-center gap-3">
                <Radar size={20} className="shrink-0 mt-0.5 sm:mt-0 text-highlight" />
                <p className="text-[14px]">
                  <strong className="font-semibold">Catch-Up Radar:</strong>{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {catchup?.inbox_count ?? 0}
                  </span>{" "}
                  Inbox baru menunggu triage ·{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {catchup?.stale_count ?? 0}
                  </span>{" "}
                  tiket mulai dingin ·{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {catchup?.due_soon_count ?? 0}
                  </span>{" "}
                  deadline dekat.
                </p>
              </div>
              <Button
                type="button"
                variant="highlight"
                size="sm"
                onClick={() => setActiveTab("inbox")}
                className="self-start sm:self-center shrink-0"
              >
                Triage Inbox
              </Button>
            </Alert>
          ) : (
            <Alert variant="soft" className="px-6 py-3.5 justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={19} className="shrink-0" />
                <p className="text-[14px]">
                  <strong>Radar Aman:</strong> Tidak ada Inbox menumpuk atau tiket yang mulai dingin.
                </p>
              </div>
            </Alert>
          )}

          {/* FOKUS HARI INI (Max 3-5) */}
          <section aria-labelledby="fokus-heading" className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 id="fokus-heading" className="text-[16px] font-semibold tracking-[-0.015em]">
                  Fokus Hari Ini
                </h2>
                <Badge variant="soft" className="font-mono">
                  {focusItems.length} / 5 slot
                </Badge>
              </div>
              <span className="text-[13px] text-muted-foreground hidden sm:inline">
                Dibatasi maksimal 5 agar tidak decision paralysis
              </span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-44 rounded-2xl bg-card border border-border animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {focusItems.map((t) => {
                  const isOverdue = Boolean(t.due_at && new Date(t.due_at).getTime() < Date.now());
                  return (
                    <article
                      key={t.id}
                      onClick={() => setDetailCode(t.ticket_code)}
                      className="bg-card text-foreground border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-panel cursor-pointer hover:border-primary transition-colors"
                    >
                      <header className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[13px] font-semibold text-primary tabular-nums">
                            {t.ticket_code}
                          </span>
                          <Badge variant="secondary">
                            {t.bucket === "kantor" ? "Kantor" : "Personal"}
                          </Badge>
                        </div>
                        <h3 className="text-[15px] font-semibold leading-snug tracking-[-0.01em]">
                          {t.title}
                        </h3>
                      </header>

                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                        <span>{t.requester_name || "Diri Sendiri"}</span>
                        <span>·</span>
                        <span className={cn(isOverdue && "text-destructive font-semibold")}>
                          {t.due_at
                            ? `Due ${formatRelativeTime(t.due_at)}`
                            : formatRelativeTime(t.created_at)}
                        </span>
                        <span>·</span>
                        <span className="font-mono">
                          {formatSourceLabel(t.source, t.metadata)}
                        </span>
                      </div>

                      <footer
                        className="flex items-center gap-2 pt-3 border-t border-border"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            quickPatch(
                              t.ticket_code,
                              { status: "done", is_focused: false },
                              `${t.ticket_code} selesai!`
                            )
                          }
                        >
                          Selesai
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            quickPatch(
                              t.ticket_code,
                              { status: "waiting_on_them", is_focused: false },
                              `${t.ticket_code} dipindah ke Waiting.`
                            )
                          }
                        >
                          Waiting
                        </Button>
                      </footer>
                    </article>
                  );
                })}

                {focusItems.length < 3 && (
                  <button
                    type="button"
                    onClick={() => setQuickCaptureOpen(true)}
                    className="min-h-[168px] rounded-2xl border-2 border-dashed border-border p-5 flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary hover:text-foreground transition-colors cursor-pointer"
                  >
                    <PlusCircle size={24} aria-hidden="true" />
                    <span className="text-[13px] font-semibold">Tambah ke Fokus</span>
                    <span className="text-[12px]">Slot kosong tersedia</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* MEJA TRIAGE */}
          <section aria-labelledby="triage-heading" className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="triage-heading" className="text-[16px] font-semibold tracking-[-0.015em]">
                Meja Triage
              </h2>
              <span className="text-[13px] text-muted-foreground hidden sm:inline">
                Klik baris untuk buka catatan internal &amp; publik
              </span>
            </div>

            <div className="flex flex-col gap-4">
              <div
                role="tablist"
                aria-label="Status Tiket"
                className="flex items-center gap-5 border-b border-border overflow-x-auto"
              >
                {(
                  [
                    { key: "inbox" as const, label: "Inbox", badge: "highlight-soft" as const },
                    { key: "queued" as const, label: "Antre", badge: "secondary" as const },
                    {
                      key: "waiting_on_them" as const,
                      label: "Waiting on Them",
                      badge: "warning" as const,
                    },
                    { key: "done" as const, label: "Selesai", badge: "soft" as const },
                    ...(tabCounts.snoozed > 0 || activeTab === "snoozed"
                      ? [{ key: "snoozed" as const, label: "Snoozed", badge: "secondary" as const }]
                      : []),
                  ]
                ).map((tab) => {
                  const selected = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.key)}
                      className={cn(
                        "inline-flex items-center gap-2 pb-2.5 border-b-2 text-[13px] font-semibold shrink-0 cursor-pointer transition-colors",
                        selected
                          ? "border-primary text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span>{tab.label}</span>
                      <Badge variant={tab.badge} className="px-1.5 py-0 font-mono">
                        {tabCounts[tab.key]}
                      </Badge>
                    </button>
                  );
                })}
              </div>

              {triageItems.length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-8 text-center">
                  <p className="text-[14px] text-muted-foreground">
                    Tidak ada tiket di tab ini. Pikiran aman.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {triageItems.map((t) => {
                    const stale = isTicketStale(t);
                    const isSnoozed = Boolean(
                      t.snoozed_until && new Date(t.snoozed_until).getTime() > Date.now()
                    );
                    const isOverdue = Boolean(
                      t.due_at &&
                        new Date(t.due_at).getTime() < Date.now() &&
                        t.status !== "done"
                    );

                    return (
                      <div
                        key={t.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setDetailCode(t.ticket_code)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setDetailCode(t.ticket_code);
                          }
                        }}
                        className="bg-card border border-border rounded-2xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:border-primary transition-colors cursor-pointer"
                      >
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[13px] font-semibold text-foreground tabular-nums">
                              {t.ticket_code}
                            </span>
                            <Badge variant="secondary">
                              {t.bucket === "kantor" ? "Kantor" : "Personal"}
                            </Badge>
                            {isSnoozed ? (
                              <Badge variant="warning">
                                Snoozed s/d {formatDateTimeId(t.snoozed_until)}
                              </Badge>
                            ) : stale ? (
                              <Badge variant="highlight-soft">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-highlight"
                                  aria-hidden="true"
                                />
                                Dingin {getStaleDays(t.last_touched_at)} hari
                              </Badge>
                            ) : isOverdue ? (
                              <Badge variant="destructive">Overdue</Badge>
                            ) : (
                              <span className="text-[12px] text-muted-foreground">
                                {formatRelativeTime(t.created_at)}
                              </span>
                            )}
                            <Badge variant="outline" className="font-mono">
                              {formatSourceLabel(t.source, t.metadata)}
                            </Badge>
                          </div>

                          <h3 className="text-[15px] font-semibold leading-snug">{t.title}</h3>
                          <p className="text-[13px] text-muted-foreground">
                            {t.requester_name || "Diri Sendiri"}
                          </p>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {t.status !== "in_progress" && t.status !== "done" && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                quickPatch(
                                  t.ticket_code,
                                  {
                                    status: "in_progress",
                                    is_focused: true,
                                    snoozed_until: null,
                                  },
                                  `${t.ticket_code} dipindahkan ke Fokus Hari Ini.`
                                )
                              }
                            >
                              Fokus
                            </Button>
                          )}
                          {t.status === "inbox" && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                quickPatch(
                                  t.ticket_code,
                                  { status: "queued" },
                                  `${t.ticket_code} masuk antrean.`
                                )
                              }
                            >
                              Antre
                            </Button>
                          )}
                          {t.status !== "waiting_on_them" && t.status !== "done" && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                quickPatch(
                                  t.ticket_code,
                                  { status: "waiting_on_them", is_focused: false },
                                  `${t.ticket_code} menunggu balasan.`
                                )
                              }
                            >
                              Waiting
                            </Button>
                          )}
                          {t.status !== "done" && (
                            <SnoozeMenu
                              isSnoozed={isSnoozed}
                              onSnooze={(snoozedUntil) =>
                                quickPatch(
                                  t.ticket_code,
                                  { snoozed_until: snoozedUntil },
                                  snoozedUntil
                                    ? `${t.ticket_code} di-snooze.`
                                    : `${t.ticket_code} diaktifkan kembali.`
                                )
                              }
                            />
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailCode(t.ticket_code)}
                          >
                            Detail
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* FLOATING QUICK CAPTURE BUTTON (Mobile < md) */}
      <div className="md:hidden fixed bottom-5 right-5 z-40">
        <Button
          type="button"
          variant="ink"
          size="lg"
          onClick={() => setQuickCaptureOpen(true)}
          className="shadow-raised"
        >
          <Plus size={19} aria-hidden="true" />
          Quick Capture
        </Button>
      </div>

      {/* MODALS */}
      <QuickCaptureModal
        open={quickCaptureOpen}
        onOpenChange={setQuickCaptureOpen}
        defaultBucket={activeBucket === "personal" ? "personal" : "kantor"}
        onCreated={() => {
          setActiveTab("inbox");
          refreshData();
        }}
      />

      <TicketDetailModal
        ticketCode={detailCode}
        onClose={() => setDetailCode(null)}
        onChanged={refreshData}
      />
    </div>
  );
}

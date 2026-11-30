import {
  ArrowRight,
  CheckCircle2,
  Hourglass,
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
import { FocusSwapDialog, type FocusSwapRequest } from "@/components/FocusSwapDialog";
import { QuickCaptureModal } from "@/components/QuickCaptureModal";
import { SnoozeMenu } from "@/components/SnoozeMenu";
import { TicketDetailModal } from "@/components/TicketDetailModal";
import { WaitingDialog } from "@/components/WaitingDialog";
import { useToast } from "@/components/Toast";
import { Alert, Badge, BrandMark, Button } from "@/components/ui";
import {
  api,
  ApiError,
  buildUndoPatch,
  getFocusFullTickets,
  type CatchupBrief,
  type Ticket,
  type TicketBucket,
  type TicketPatch,
} from "@/lib/api";
import { STATUS_LABEL, isAntre } from "@/lib/status";
import { useTheme } from "@/lib/theme";
import {
  cn,
  formatDateTimeId,
  formatRelativeTime,
  formatSourceLabel,
  getStaleDays,
  isFollowUpDue,
  isTicketStale,
} from "@/lib/utils";

type BucketFilter = "all" | TicketBucket;
type TriageTab = "antre" | "waiting_on_them" | "done" | "snoozed";

const DONE_TAB_DAYS = 14;
const DEFAULT_FOCUS_LIMIT = 3;
const AUTO_REFRESH_MS = 60_000;
const DUE_SOON_MS = 48 * 60 * 60 * 1000;

/** "→ next step" under a ticket title: the first thing to read when coming back to it. */
function NextActionLine({ ticket }: { ticket: Ticket }) {
  if (!ticket.next_action) return null;
  return (
    <p className="flex items-start gap-1.5 text-[13px] text-foreground">
      <ArrowRight size={14} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
      <span className="leading-snug">{ticket.next_action}</span>
    </p>
  );
}

/** Nunggu Orang: what, since when, and when to chase. */
function WaitingLine({ ticket }: { ticket: Ticket }) {
  const since = ticket.waiting_since ? formatRelativeTime(ticket.waiting_since).toLowerCase() : null;
  return (
    <p className="flex items-start gap-1.5 text-[13px] text-foreground">
      <Hourglass size={14} className="shrink-0 mt-0.5 text-warning-foreground" aria-hidden="true" />
      <span className="leading-snug">
        {ticket.waiting_for ? `Nunggu: ${ticket.waiting_for}` : "Nunggu balasan"}
        <span className="text-muted-foreground">
          {since && ` · sejak ${since}`}
          {ticket.follow_up_at && ` · follow-up ${formatDateTimeId(ticket.follow_up_at)}`}
        </span>
      </span>
    </p>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [catchup, setCatchup] = useState<CatchupBrief | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [doneTickets, setDoneTickets] = useState<Ticket[]>([]);
  const [snoozedTickets, setSnoozedTickets] = useState<Ticket[]>([]);
  const [searchResults, setSearchResults] = useState<Ticket[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataVersion, setDataVersion] = useState(0);

  const [activeBucket, setActiveBucket] = useState<BucketFilter>("all");
  const [activeTab, setActiveTab] = useState<TriageTab>("antre");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [detailCode, setDetailCode] = useState<string | null>(null);
  const [swapRequest, setSwapRequest] = useState<FocusSwapRequest | null>(null);
  const [waitingTicket, setWaitingTicket] = useState<Ticket | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const triageRef = useRef<HTMLElement>(null);
  const firstFetchDoneRef = useRef(false);

  const closeDetail = useCallback(() => setDetailCode(null), []);

  const refreshInFlightRef = useRef(false);

  /** `background` refreshes (polling, tab focus) skip overlapping runs and never show error toasts. */
  const refreshData = useCallback(async (background = false) => {
    if (background && refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    const isFirst = !firstFetchDoneRef.current;
    firstFetchDoneRef.current = true;
    try {
      const [brief, activeRes, doneRes, snoozedRes] = await Promise.all([
        api.owner.getCatchup(isFirst),
        api.owner.listTickets({
          statuses: ["inbox", "queued", "in_progress", "waiting_on_them"],
          snoozed: "exclude",
          limit: 200,
        }),
        api.owner.listTickets({
          status: "done",
          done_within_days: DONE_TAB_DAYS,
          snoozed: "include",
          limit: 50,
        }),
        api.owner.listTickets({ snoozed: "only", limit: 100 }),
      ]);
      setCatchup(brief);
      setTickets(activeRes.tickets);
      setDoneTickets(doneRes.tickets);
      setSnoozedTickets(snoozedRes.tickets);
      setDataVersion((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      if (!background) {
        showToast(err instanceof ApiError ? err.message : "Gagal memuat data.");
      }
    } finally {
      refreshInFlightRef.current = false;
      setLoading(false);
    }
  }, [navigate, showToast]);

  // Keep the radar fresh: tickets created by an AI Agent show up without a manual reload.
  useEffect(() => {
    if (checkingAuth) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") refreshData(true);
    };
    document.addEventListener("visibilitychange", refreshIfVisible);
    const timer = window.setInterval(refreshIfVisible, AUTO_REFRESH_MS);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.clearInterval(timer);
    };
  }, [checkingAuth, refreshData]);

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

  // Shortcuts: Ctrl+K or "/" focuses search, "N" opens Quick Capture.
  useEffect(() => {
    function focusSearch() {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }
    function onKeyDown(e: KeyboardEvent) {
      const dialogOpen = Boolean(document.querySelector('[role="dialog"]'));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!dialogOpen) focusSearch();
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (typing || dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        focusSearch();
      } else if (e.key.toLowerCase() === "n") {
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

  // Server-side search (covers notes and archived tickets), debounced.
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api.owner
        .listTickets({
          q,
          bucket: activeBucket === "all" ? undefined : activeBucket,
          snoozed: "include",
          include_archived: true,
          limit: 50,
        })
        .then((res) => {
          if (!cancelled) setSearchResults(res.tickets);
        })
        .catch((err) => {
          if (!cancelled) showToast(err instanceof ApiError ? err.message : "Pencarian gagal.");
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, activeBucket, dataVersion, showToast]);

  /**
   * One-click actions from cards and rows. The toast offers "Batalkan" which restores the previous state.
   * No undo after a focus swap, because that changed two tickets.
   */
  async function quickPatch(
    ticket: Ticket,
    patch: TicketPatch,
    toastMsg: string,
    allowUndo = true
  ): Promise<void> {
    const code = ticket.ticket_code;
    const run = async (swapOutCode?: string) => {
      await api.owner.updateTicket(
        code,
        swapOutCode ? { ...patch, swap_out_code: swapOutCode } : patch
      );
      if (swapOutCode) {
        showToast(`${toastMsg} ${swapOutCode} kembali ke Antre.`);
      } else if (allowUndo) {
        const undo = buildUndoPatch(ticket, patch);
        showToast(toastMsg, {
          label: "Batalkan",
          onClick: () => void quickPatch(ticket, undo, `${code} dikembalikan.`, false),
        });
      } else {
        showToast(toastMsg);
      }
      await refreshData();
    };
    try {
      await run();
    } catch (err) {
      const focused = getFocusFullTickets(err);
      if (focused) {
        setSwapRequest({ focused, incomingLabel: code, retry: run });
      } else {
        showToast(err instanceof ApiError ? err.message : "Gagal memperbarui tiket.");
      }
    }
  }

  function goToAntre() {
    setSearchQuery("");
    setActiveTab("antre");
    triageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const matchesBucket = useCallback(
    (t: Ticket) => activeBucket === "all" || t.bucket === activeBucket,
    [activeBucket]
  );

  const filteredActive = useMemo(() => tickets.filter(matchesBucket), [tickets, matchesBucket]);
  const filteredDone = useMemo(() => doneTickets.filter(matchesBucket), [doneTickets, matchesBucket]);
  const filteredSnoozed = useMemo(
    () => snoozedTickets.filter(matchesBucket),
    [snoozedTickets, matchesBucket]
  );

  const focusLimit = catchup?.focus_limit ?? DEFAULT_FOCUS_LIMIT;
  // Fokus always shows every in-progress ticket, regardless of the bucket filter,
  // so nothing being worked on can be hidden by a filter.
  const focusItems = useMemo(() => tickets.filter((t) => t.status === "in_progress"), [tickets]);
  const freeSlots = Math.max(0, focusLimit - focusItems.length);

  const antreItems = useMemo(
    () =>
      filteredActive
        .filter((t) => isAntre(t.status))
        // New (inbox) tickets first, otherwise keep the server's priority order.
        .sort((a, b) => Number(b.status === "inbox") - Number(a.status === "inbox")),
    [filteredActive]
  );

  const tabCounts = useMemo(
    () => ({
      antre: antreItems.length,
      waiting_on_them: filteredActive.filter((t) => t.status === "waiting_on_them").length,
      done: filteredDone.length,
      snoozed: filteredSnoozed.length,
    }),
    [antreItems, filteredActive, filteredDone, filteredSnoozed]
  );

  const triageItems = useMemo(() => {
    if (activeTab === "snoozed") return filteredSnoozed;
    if (activeTab === "done") return filteredDone;
    if (activeTab === "antre") return antreItems;
    return filteredActive.filter((t) => t.status === activeTab);
  }, [activeTab, antreItems, filteredActive, filteredDone, filteredSnoozed]);

  // All counters on screen come from the same loaded lists, so sidebar, tabs and banner always agree.
  const bucketCounts = useMemo(
    () => ({
      all: tickets.length,
      kantor: tickets.filter((t) => t.bucket === "kantor").length,
      personal: tickets.filter((t) => t.bucket === "personal").length,
    }),
    [tickets]
  );

  const radar = useMemo(() => {
    const soon = Date.now() + DUE_SOON_MS;
    return {
      newCount: filteredActive.filter((t) => t.status === "inbox").length,
      staleCount: filteredActive.filter((t) => isTicketStale(t)).length,
      followUpCount: filteredActive.filter((t) => isFollowUpDue(t)).length,
      dueSoonCount: filteredActive.filter(
        (t) => t.due_at !== null && new Date(t.due_at).getTime() <= soon
      ).length,
    };
  }, [filteredActive]);

  const bucketSuffix =
    activeBucket === "all" ? "" : ` di ${activeBucket === "kantor" ? "Kantor" : "Personal"}`;

  const isSearching = searchResults !== null;
  const listItems = isSearching ? searchResults : triageItems;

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
    radar.newCount > 0 ||
    radar.staleCount > 0 ||
    radar.dueSoonCount > 0 ||
    radar.followUpCount > 0;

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
                setSearchQuery("");
                setActiveTab("antre");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              title="Radar Utama"
              aria-label="Radar Utama"
              className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center cursor-pointer"
            >
              <LayoutDashboard size={19} />
            </button>
            <button
              type="button"
              onClick={goToAntre}
              title="Meja Triage"
              aria-label="Meja Triage"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ListTodo size={19} />
            </button>
            <button
              type="button"
              onClick={() => setQuickCaptureOpen(true)}
              title="Quick Capture (N)"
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
                    count: bucketCounts.all,
                  },
                  {
                    key: "kantor" as const,
                    label: "Kantor",
                    dot: "bg-info",
                    count: bucketCounts.kantor,
                  },
                  {
                    key: "personal" as const,
                    label: "Personal",
                    dot: "bg-muted-foreground",
                    count: bucketCounts.personal,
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
                <span>Nunggu Orang</span>
                <span className="font-mono text-[12px] px-1.5 py-0.5 rounded-full bg-warning text-warning-foreground tabular-nums">
                  {tabCounts.waiting_on_them}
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
                  {tabCounts.snoozed}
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
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearchQuery("");
                      e.currentTarget.blur();
                    }
                  }}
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
                title="Shortcut: N"
              >
                <Plus size={17} aria-hidden="true" />
                Quick Capture
                <kbd className="ml-1 px-1.5 rounded-sm bg-card/20 font-mono text-[11px]">N</kbd>
              </Button>
            </div>
          </header>

          {/* MOBILE BUCKET PILLS (< md) */}
          <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                {
                  key: "all" as const,
                  label: `Semua (${bucketCounts.all})`,
                },
                {
                  key: "kantor" as const,
                  label: `Kantor (${bucketCounts.kantor})`,
                },
                {
                  key: "personal" as const,
                  label: `Personal (${bucketCounts.personal})`,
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
                  <strong className="font-semibold">Catch-Up Radar{bucketSuffix}:</strong>{" "}
                  <span className="font-mono font-semibold tabular-nums">{radar.newCount}</span>{" "}
                  tiket baru di Antre ·{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {radar.staleCount}
                  </span>{" "}
                  tiket mulai dingin ·{" "}
                  <span className="font-mono font-semibold tabular-nums">
                    {radar.dueSoonCount}
                  </span>{" "}
                  deadline dekat
                  {radar.followUpCount > 0 && (
                    <>
                      {" · "}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setActiveTab("waiting_on_them");
                          triageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="underline underline-offset-2 cursor-pointer"
                      >
                        <span className="font-mono font-semibold tabular-nums">
                          {radar.followUpCount}
                        </span>{" "}
                        perlu follow-up
                      </button>
                    </>
                  )}
                  .
                </p>
              </div>
              <Button
                type="button"
                variant="highlight"
                size="sm"
                onClick={goToAntre}
                className="self-start sm:self-center shrink-0"
              >
                Lihat Antre
              </Button>
            </Alert>
          ) : (
            <Alert variant="soft" className="px-6 py-3.5 justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={19} className="shrink-0" />
                <p className="text-[14px]">
                  <strong>Radar Aman:</strong> Tidak ada tiket baru menumpuk atau tiket yang mulai dingin.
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
                  {focusItems.length} / {focusLimit} slot
                </Badge>
              </div>
              <span className="text-[13px] text-muted-foreground hidden sm:inline">
                Maksimal {focusLimit} supaya kepala tetap jernih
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
                        <NextActionLine ticket={t} />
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
                              t,
                              { status: "done" },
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
                          onClick={() => setWaitingTicket(t)}
                        >
                          Nunggu
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title="Kembalikan ke Antre"
                          onClick={() =>
                            quickPatch(
                              t,
                              { status: "queued" },
                              `${t.ticket_code} kembali ke Antre.`
                            )
                          }
                        >
                          Lepas
                        </Button>
                      </footer>
                    </article>
                  );
                })}

                {Array.from({ length: freeSlots }, (_, i) => (
                  <button
                    key={`slot-${i}`}
                    type="button"
                    onClick={goToAntre}
                    className="min-h-[168px] rounded-2xl border-2 border-dashed border-border p-5 flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary hover:text-foreground transition-colors cursor-pointer"
                  >
                    <PlusCircle size={24} aria-hidden="true" />
                    <span className="text-[13px] font-semibold">Slot kosong</span>
                    <span className="text-[12px]">Pilih dari Antre</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* MEJA TRIAGE */}
          <section
            ref={triageRef}
            aria-labelledby="triage-heading"
            className="flex flex-col gap-4 scroll-mt-20"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="triage-heading" className="text-[16px] font-semibold tracking-[-0.015em]">
                {isSearching ? `Hasil pencarian (${listItems.length})` : "Meja Triage"}
              </h2>
              {isSearching ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-[13px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Hapus pencarian
                </button>
              ) : (
                <span className="text-[13px] text-muted-foreground hidden sm:inline">
                  Klik baris untuk buka catatan internal &amp; publik
                </span>
              )}
            </div>

            <div className="flex flex-col gap-4">
              {isSearching && (
                <p className="text-[12px] text-muted-foreground -mt-2">
                  Mencari di kode, judul, deskripsi, pengirim, dan catatan. Termasuk tiket selesai,
                  snoozed, dan arsip.
                </p>
              )}
              <div
                role="tablist"
                aria-label="Status Tiket"
                className={cn(
                  "flex items-center gap-5 border-b border-border overflow-x-auto",
                  isSearching && "hidden"
                )}
              >
                {(
                  [
                    { key: "antre" as const, label: "Antre", badge: "secondary" as const },
                    {
                      key: "waiting_on_them" as const,
                      label: "Nunggu Orang",
                      badge: "warning" as const,
                    },
                    {
                      key: "done" as const,
                      label: `Selesai (${DONE_TAB_DAYS} hari)`,
                      badge: "soft" as const,
                    },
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

              {listItems.length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-8 text-center">
                  <p className="text-[14px] text-muted-foreground">
                    {isSearching
                      ? "Tidak ada tiket yang cocok."
                      : "Tidak ada tiket di tab ini. Pikiran aman."}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {listItems.map((t) => {
                    const stale = isTicketStale(t);
                    const isNew = t.status === "inbox";
                    const isClosed = t.status === "done" || t.status === "archived";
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
                            {isNew && (
                              <Badge variant="highlight">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-current"
                                  aria-hidden="true"
                                />
                                Baru
                              </Badge>
                            )}
                            {isSearching && (
                              <Badge variant="outline">{STATUS_LABEL[t.status]}</Badge>
                            )}
                            <Badge variant="secondary">
                              {t.bucket === "kantor" ? "Kantor" : "Personal"}
                            </Badge>
                            {isSnoozed ? (
                              <Badge variant="warning">
                                Snoozed s/d {formatDateTimeId(t.snoozed_until)}
                              </Badge>
                            ) : isFollowUpDue(t) ? (
                              <Badge variant="highlight">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-current"
                                  aria-hidden="true"
                                />
                                Saatnya follow-up
                              </Badge>
                            ) : isOverdue && !isClosed ? (
                              <Badge variant="destructive">Overdue</Badge>
                            ) : stale ? (
                              <Badge variant="highlight-soft">
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-highlight"
                                  aria-hidden="true"
                                />
                                Dingin {getStaleDays(t.last_touched_at)} hari
                              </Badge>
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
                          {t.status === "waiting_on_them" ? (
                            <WaitingLine ticket={t} />
                          ) : (
                            <NextActionLine ticket={t} />
                          )}
                          <p className="text-[13px] text-muted-foreground">
                            {t.requester_name || "Diri Sendiri"}
                          </p>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!isClosed && t.status !== "in_progress" && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() =>
                                quickPatch(
                                  t,
                                  { status: "in_progress", snoozed_until: null },
                                  `${t.ticket_code} masuk Fokus Hari Ini.`
                                )
                              }
                            >
                              Fokus
                            </Button>
                          )}
                          {(isAntre(t.status) || t.status === "in_progress") && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setWaitingTicket(t)}
                            >
                              Nunggu
                            </Button>
                          )}
                          {(t.status === "waiting_on_them" || isClosed) && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                quickPatch(
                                  t,
                                  { status: "queued" },
                                  isClosed
                                    ? `${t.ticket_code} dibuka lagi di Antre.`
                                    : `${t.ticket_code} kembali ke Antre.`
                                )
                              }
                            >
                              {t.status === "archived"
                                ? "Pulihkan"
                                : t.status === "done"
                                  ? "Buka Lagi"
                                  : "Ke Antre"}
                            </Button>
                          )}
                          {!isClosed && (
                            <SnoozeMenu
                              isSnoozed={isSnoozed}
                              onSnooze={(snoozedUntil) =>
                                quickPatch(
                                  t,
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
        onCreated={(ticket) => {
          if (ticket.status !== "in_progress") setActiveTab("antre");
          refreshData();
        }}
        onFocusFull={setSwapRequest}
      />

      <TicketDetailModal
        ticketCode={detailCode}
        onClose={closeDetail}
        onChanged={refreshData}
        onFocusFull={setSwapRequest}
      />

      <FocusSwapDialog request={swapRequest} onClose={() => setSwapRequest(null)} />

      <WaitingDialog
        ticket={waitingTicket}
        onClose={() => setWaitingTicket(null)}
        onConfirm={(t, result) =>
          quickPatch(
            t,
            { status: "waiting_on_them", ...result },
            `${t.ticket_code} pindah ke Nunggu Orang.`
          )
        }
      />
    </div>
  );
}

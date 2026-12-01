import {
  AlertCircle,
  CheckCircle2,
  Columns3,
  Hourglass,
  LayoutDashboard,
  Link2,
  ListChecks,
  LogOut,
  Moon,
  MoreVertical,
  Plus,
  PlusCircle,
  Radar,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { FocusSwapDialog, type FocusSwapRequest } from "@/components/FocusSwapDialog";
import { KanbanBoard, type KanbanColumnId } from "@/components/KanbanBoard";
import { QuickCaptureModal } from "@/components/QuickCaptureModal";
import { SettingsModal, type SettingsTab } from "@/components/SettingsModal";
import { SnoozeMenu } from "@/components/SnoozeMenu";
import { TicketDetailModal } from "@/components/TicketDetailModal";
import { WaitingDialog, type WaitingStatus } from "@/components/WaitingDialog";
import { useToast } from "@/components/Toast";
import {
  Alert,
  Badge,
  BrandMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui";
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
import { STATUS_LABEL, isAntre, isWaitingStatus } from "@/lib/status";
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
type TriageTab = "antre" | "waiting_on_them" | "on_hold" | "done" | "snoozed";
type DashboardView = "radar" | "kanban";

const DONE_TAB_DAYS = 14;
const DEFAULT_FOCUS_LIMIT = 3;
const AUTO_REFRESH_MS = 60_000;
const DUE_SOON_MS = 48 * 60 * 60 * 1000;

function preferredScrollBehavior(): ScrollBehavior {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return "auto";
  }
  return "smooth";
}

/** Compact subtask progress + next open item under a ticket title. */
function SubtasksLine({ ticket }: { ticket: Ticket }) {
  const subtasks = ticket.subtasks ?? [];
  if (subtasks.length === 0) {
    if (!ticket.next_action) return null;
    return (
      <p className="flex items-start gap-1.5 text-[13px] text-foreground">
        <ListChecks size={14} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
        <span className="leading-snug">{ticket.next_action}</span>
      </p>
    );
  }
  const doneCount = subtasks.filter((s) => s.done).length;
  const nextOpen = subtasks.find((s) => !s.done);
  return (
    <p className="flex items-start gap-1.5 text-[13px] text-foreground">
      <ListChecks size={14} className="shrink-0 mt-0.5 text-primary" aria-hidden="true" />
      <span className="leading-snug">
        <span className="font-mono text-[12px] font-semibold text-primary tabular-nums">
          {doneCount}/{subtasks.length}
        </span>{" "}
        {nextOpen ? nextOpen.title : "Semua sub-task selesai"}
      </span>
    </p>
  );
}

/** Waiting / On Hold: what, since when, and when to chase. */
function WaitingLine({ ticket }: { ticket: Ticket }) {
  const since = ticket.waiting_since ? formatRelativeTime(ticket.waiting_since).toLowerCase() : null;
  const fallbackLabel = ticket.status === "on_hold" ? "Menunggu pihak lain" : "Nunggu balasan pelapor";
  const prefix = ticket.status === "on_hold" ? "On Hold" : "Pelapor";
  return (
    <p className="flex items-start gap-1.5 text-[13px] text-foreground">
      <Hourglass size={14} className="shrink-0 mt-0.5 text-warning-foreground" aria-hidden="true" />
      <span className="leading-snug">
        {ticket.waiting_for ? `${prefix}: ${ticket.waiting_for}` : fallbackLabel}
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
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const [activeBucket, setActiveBucket] = useState<BucketFilter>("all");
  const [view, setView] = useState<DashboardView>("radar");
  const [activeTab, setActiveTab] = useState<TriageTab>("antre");
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [detailCode, setDetailCode] = useState<string | null>(null);
  const [swapRequest, setSwapRequest] = useState<FocusSwapRequest | null>(null);
  const [waitingRequest, setWaitingRequest] = useState<{
    ticket: Ticket;
    initialStatus?: WaitingStatus;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const triageRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Partial<Record<TriageTab, HTMLButtonElement | null>>>({});
  const firstFetchDoneRef = useRef(false);

  const closeDetail = useCallback(() => setDetailCode(null), []);

  const refreshInFlightRef = useRef(false);

  /** `background` refreshes (polling, tab focus) skip overlapping runs and never show error toasts. */
  const refreshData = useCallback(async (background = false) => {
    if (background && refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    const isFirst = !firstFetchDoneRef.current;
    firstFetchDoneRef.current = true;
    if (!background) setLoadError(null);
    try {
      const [brief, activeRes, doneRes, snoozedRes] = await Promise.all([
        api.owner.getCatchup(isFirst),
        api.owner.listTickets({
          statuses: ["inbox", "queued", "in_progress", "waiting_on_them", "on_hold"],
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
      setHasLoadedOnce(true);
      setLoadError(null);
      setDataVersion((v) => v + 1);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      if (!background) {
        const msg = err instanceof ApiError ? err.message : "Gagal memuat data.";
        setLoadError(msg);
        showToast(msg);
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

  function openSettings(tab: SettingsTab = "general") {
    setSettingsTab(tab);
    setSettingsOpen(true);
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
      setSearchLoading(false);
      setSearchError(null);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);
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
          if (!cancelled) {
            setSearchResults(res.tickets);
            setSearchError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            const msg = err instanceof ApiError ? err.message : "Pencarian gagal.";
            setSearchError(msg);
            showToast(msg);
          }
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, activeBucket, dataVersion, searchRetryTick, showToast]);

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
    setView("radar");
    setSearchQuery("");
    setActiveTab("antre");
    triageRef.current?.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
  }

  function handleKanbanMove(ticket: Ticket, targetColumn: KanbanColumnId) {
    if (targetColumn === "waiting_on_them" || targetColumn === "on_hold") {
      setWaitingRequest({ ticket, initialStatus: targetColumn });
      return;
    }
    if (targetColumn === "antre") {
      void quickPatch(ticket, { status: "queued" }, `${ticket.ticket_code} pindah ke Antre.`);
      return;
    }
    if (targetColumn === "in_progress") {
      void quickPatch(
        ticket,
        { status: "in_progress", snoozed_until: null },
        `${ticket.ticket_code} masuk Fokus Hari Ini.`
      );
      return;
    }
    if (targetColumn === "done") {
      void quickPatch(ticket, { status: "done" }, `${ticket.ticket_code} selesai!`);
    }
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
      on_hold: filteredActive.filter((t) => t.status === "on_hold").length,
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
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-2 bg-card border-b border-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size="sm" ringColor="border-card" />
          <div className="flex flex-col min-w-0">
            <span className="text-[13px] font-semibold leading-tight truncate">Opty Radar</span>
            <span className="font-mono text-[11px] text-muted-foreground truncate">
              {catchup?.last_owner_seen_at
                ? `Cek ${formatRelativeTime(catchup.last_owner_seen_at).toLowerCase()}`
                : "Siap triage"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ganti tema tampilan"
            className="w-11 h-11 rounded-full bg-secondary text-secondary-foreground hover:bg-accent active:opacity-80 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {theme === "dark" ? (
              <Sun size={18} aria-hidden="true" />
            ) : (
              <Moon size={18} aria-hidden="true" />
            )}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Menu lainnya"
                className="w-11 h-11 rounded-full bg-secondary text-secondary-foreground hover:bg-accent active:opacity-80 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MoreVertical size={18} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyPublicFormUrl}>
                <Link2 size={15} aria-hidden="true" />
                Salin Link Form Publik (/submit)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openSettings("general")}>
                <Settings size={15} aria-hidden="true" />
                Pengaturan
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleLogout} destructive>
                <LogOut size={15} aria-hidden="true" />
                Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
              onClick={() => setQuickCaptureOpen(true)}
              title="Quick Capture (N)"
              aria-label="Quick Capture"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PlusCircle size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setView("radar");
                window.scrollTo({ top: 0, behavior: preferredScrollBehavior() });
              }}
              title="Radar Utama"
              aria-label="Radar Utama"
              aria-pressed={view === "radar"}
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                view === "radar"
                  ? "bg-primary text-primary-foreground"
                  : "text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10"
              )}
            >
              <LayoutDashboard size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setView("kanban");
                window.scrollTo({ top: 0, behavior: preferredScrollBehavior() });
              }}
              title="Kanban Board"
              aria-label="Kanban Board"
              aria-pressed={view === "kanban"}
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                view === "kanban"
                  ? "bg-primary text-primary-foreground"
                  : "text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10"
              )}
            >
              <Columns3 size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={copyPublicFormUrl}
              title="Salin Link Public Form (/submit)"
              aria-label="Salin Link Public Form"
              className="w-10 h-10 rounded-full text-rail-foreground/70 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Link2 size={19} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => openSettings("general")}
            title="Pengaturan"
            aria-label="Pengaturan"
            className="w-10 h-10 rounded-full text-rail-foreground/75 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Settings size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title="Ganti Tema Terang / Gelap"
            aria-label="Ganti Tema Terang atau Gelap"
            className="w-10 h-10 rounded-full text-rail-foreground/75 hover:text-rail-foreground hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {theme === "dark" ? (
              <Sun size={19} aria-hidden="true" />
            ) : (
              <Moon size={19} aria-hidden="true" />
            )}
          </button>
        </div>
      </nav>

      {/* 2. SIDEBAR KATEGORI & RADAR CEPAT (Desktop >= md) */}
      <aside
        aria-label="Filter kategori dan radar"
        className="hidden md:flex flex-col justify-between w-60 shrink-0 min-h-screen sticky top-0 max-h-screen p-6 bg-sidebar text-sidebar-foreground border-r border-sidebar-border"
      >
        <div className="flex flex-col gap-8">
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground mb-2">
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
                  aria-pressed={activeBucket === item.key}
                  onClick={() => setActiveBucket(item.key)}
                  className={cn(
                    "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
            <p className="text-[12px] font-semibold text-muted-foreground mb-2">
              Radar Cepat
            </p>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                aria-pressed={view === "radar" && activeTab === "waiting_on_them"}
                onClick={() => {
                  setView("radar");
                  setActiveTab("waiting_on_them");
                }}
                className={cn(
                  "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === "radar" && activeTab === "waiting_on_them"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span>Menunggu Pelapor</span>
                <span className="font-mono text-[12px] px-1.5 py-0.5 rounded-full bg-warning text-warning-foreground tabular-nums">
                  {tabCounts.waiting_on_them}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={view === "radar" && activeTab === "on_hold"}
                onClick={() => {
                  setView("radar");
                  setActiveTab("on_hold");
                }}
                className={cn(
                  "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === "radar" && activeTab === "on_hold"
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span>On Hold</span>
                <span className="font-mono text-[12px] px-1.5 py-0.5 rounded-full bg-highlight-soft text-highlight-soft-foreground tabular-nums">
                  {tabCounts.on_hold}
                </span>
              </button>
              <button
                type="button"
                aria-pressed={view === "radar" && activeTab === "snoozed"}
                onClick={() => {
                  setView("radar");
                  setActiveTab("snoozed");
                }}
                className={cn(
                  "flex items-center justify-between px-4 py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === "radar" && activeTab === "snoozed"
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
          <div className="p-4 rounded-2xl bg-surface border border-border flex flex-col gap-1.5">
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
            <button
              type="button"
              onClick={() => openSettings("mcp")}
              className="self-start text-[12px] font-semibold text-primary hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              Kelola token &amp; URL
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-sidebar-border flex items-center justify-between">
          <span className="text-[13px] text-muted-foreground">Single Owner</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* 3. MAIN CANVAS */}
      <main className="flex-1 min-w-0 p-4 md:p-8">
        <div
          className={cn(
            "mx-auto flex flex-col gap-7",
            view === "kanban" ? "max-w-[1440px]" : "max-w-5xl"
          )}
        >
          {/* TOP HEADER + SEARCH + QUICK CAPTURE */}
          <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-[28px] font-bold tracking-[-0.035em] leading-tight">
                Radar Tiket
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {lastCheckedText} ·{" "}
                {view === "kanban"
                  ? "Tampilan Kanban Board"
                  : `${focusItems.length}/${focusLimit} slot fokus · ${antreItems.length} di Antre`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                <label
                  htmlFor="dashboard-search"
                  className="text-[12px] font-semibold text-muted-foreground shrink-0"
                >
                  Cari
                </label>
                <div className="relative flex-1 sm:w-72">
                  <Search
                    size={16}
                    className="text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="dashboard-search"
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
                    className="w-full min-h-11 md:min-h-0 pl-9 pr-14 py-2 rounded-lg bg-card border border-input text-foreground placeholder:text-muted-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground font-mono text-[11px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    Ctrl K
                  </kbd>
                </div>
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

          {/* MOBILE VIEW SWITCHER & BUCKET PILLS (< md) */}
          <div className="flex md:hidden flex-col gap-2.5">
            <div
              className="grid grid-cols-2 rounded-full p-1 bg-secondary"
              role="group"
              aria-label="Tampilan dashboard"
            >
              <button
                type="button"
                aria-pressed={view === "radar"}
                onClick={() => setView("radar")}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === "radar" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                Radar Utama
              </button>
              <button
                type="button"
                aria-pressed={view === "kanban"}
                onClick={() => setView("kanban")}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  view === "kanban" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                Kanban Board
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter kategori">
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
                  aria-pressed={activeBucket === item.key}
                  onClick={() => setActiveBucket(item.key)}
                  className={cn(
                    "min-h-11 px-4 py-2 rounded-full text-[12px] font-semibold shrink-0 cursor-pointer transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    activeBucket === item.key
                      ? "bg-foreground text-card"
                      : "bg-card border border-border text-foreground"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loadError && (
            <Alert variant="destructive" className="justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5">
                <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                <span className="text-[13px] font-medium">
                  Gagal memuat data radar: {loadError}
                </span>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => refreshData(false)}>
                Coba Lagi
              </Button>
            </Alert>
          )}

          {view === "kanban" ? (
            <section aria-label="Kanban Board" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[16px] font-semibold tracking-[-0.015em]">
                    {isSearching
                      ? `Hasil pencarian di Board (${searchResults.length})`
                      : `Kanban Board${bucketSuffix}`}
                  </h2>
                  <span className="hidden sm:inline text-[12px] text-muted-foreground">
                    · Seret kartu antar kolom untuk ubah status
                  </span>
                </div>
                {isSearching && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="min-h-11 md:min-h-0 inline-flex items-center text-[13px] font-semibold text-primary hover:underline cursor-pointer rounded-lg px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Hapus pencarian
                  </button>
                )}
              </div>

              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4" aria-busy="true">
                  <span className="sr-only">Memuat Kanban Board...</span>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-64 rounded-2xl bg-card border border-border animate-pulse" />
                  ))}
                </div>
              ) : (
                <KanbanBoard
                  tickets={
                    isSearching ? searchResults : [...filteredActive, ...filteredDone]
                  }
                  totalFocusCount={focusItems.length}
                  focusLimit={focusLimit}
                  isSearching={isSearching}
                  onOpenTicket={setDetailCode}
                  onMoveTicket={handleKanbanMove}
                />
              )}
            </section>
          ) : (
            <>
              {/* AFTER-HYPERFOCUS CATCH-UP BANNER */}
          {loading || (loadError && !hasLoadedOnce) ? null : hasAlerts ? (
            <Alert
              variant="highlight"
              className="flex-col sm:flex-row sm:items-center justify-between px-6 py-4"
            >
              <div className="flex items-start sm:items-center gap-3">
                <Radar
                  size={20}
                  className="shrink-0 mt-0.5 sm:mt-0 text-highlight-soft-foreground"
                  aria-hidden="true"
                />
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
                          const hasCustomerFollowUp = filteredActive.some(
                            (t) => t.status === "waiting_on_them" && isFollowUpDue(t)
                          );
                          setActiveTab(hasCustomerFollowUp ? "waiting_on_them" : "on_hold");
                          triageRef.current?.scrollIntoView({
                            behavior: preferredScrollBehavior(),
                            block: "start",
                          });
                        }}
                        className="min-h-11 md:min-h-0 inline-flex items-center underline underline-offset-2 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                <CheckCircle2 size={19} className="shrink-0" aria-hidden="true" />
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-busy="true">
                <span className="sr-only">Memuat kartu fokus hari ini...</span>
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
                      className="bg-card text-foreground border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-panel hover:border-primary transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailCode(t.ticket_code)}
                        aria-label={`Buka detail ${t.ticket_code}: ${t.title}`}
                        className="flex-1 text-left flex flex-col justify-between gap-4 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <header className="flex flex-col gap-1.5 w-full">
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
                          <SubtasksLine ticket={t} />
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
                      </button>

                      <footer className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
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
                          onClick={() => setWaitingRequest({ ticket: t })}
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
                    className="min-h-[168px] rounded-2xl border-2 border-dashed border-border p-5 flex flex-col items-center justify-center gap-1 text-muted-foreground hover:border-primary hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  className="min-h-11 md:min-h-0 inline-flex items-center text-[13px] font-semibold text-primary hover:underline cursor-pointer rounded-lg px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
              {(() => {
                const tabs: Array<{
                  key: TriageTab;
                  label: string;
                  badge: "secondary" | "warning" | "highlight-soft" | "soft";
                }> = [
                  { key: "antre", label: "Antre", badge: "secondary" },
                  { key: "waiting_on_them", label: "Menunggu Pelapor", badge: "warning" },
                  { key: "on_hold", label: "On Hold", badge: "highlight-soft" },
                  { key: "done", label: `Selesai (${DONE_TAB_DAYS} hari)`, badge: "soft" },
                  ...(tabCounts.snoozed > 0 || activeTab === "snoozed"
                    ? [{ key: "snoozed" as const, label: "Snoozed", badge: "secondary" as const }]
                    : []),
                ];

                function handleTabKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>, idx: number) {
                  let nextIdx: number | null = null;
                  if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
                  else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
                  else if (e.key === "Home") nextIdx = 0;
                  else if (e.key === "End") nextIdx = tabs.length - 1;
                  if (nextIdx === null) return;
                  e.preventDefault();
                  const nextKey = tabs[nextIdx].key;
                  setActiveTab(nextKey);
                  tabRefs.current[nextKey]?.focus();
                }

                return (
                  <div
                    role="tablist"
                    aria-label="Status Tiket"
                    className={cn(
                      "flex items-center gap-5 border-b border-border overflow-x-auto",
                      isSearching && "hidden"
                    )}
                  >
                    {tabs.map((tab, idx) => {
                      const selected = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          ref={(el) => {
                            tabRefs.current[tab.key] = el;
                          }}
                          id={`triage-tab-${tab.key}`}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          aria-controls="triage-tabpanel"
                          tabIndex={selected ? 0 : -1}
                          onClick={() => setActiveTab(tab.key)}
                          onKeyDown={(e) => handleTabKeyDown(e, idx)}
                          className={cn(
                            "inline-flex items-center gap-2 min-h-11 md:min-h-0 pb-2.5 pt-1 md:pt-0 border-b-2 text-[13px] font-semibold shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
                );
              })()}

              <div
                role={!isSearching ? "tabpanel" : undefined}
                id="triage-tabpanel"
                aria-labelledby={!isSearching ? `triage-tab-${activeTab}` : undefined}
              >
                {isSearching && searchError ? (
                  <Alert variant="destructive" className="justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2.5">
                      <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                      <span className="text-[13px]">Pencarian gagal: {searchError}</span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSearchRetryTick((c) => c + 1)}
                    >
                      Coba Lagi
                    </Button>
                  </Alert>
                ) : (loading && !isSearching) || (searchLoading && listItems.length === 0) ? (
                  <div className="flex flex-col gap-2.5" aria-busy="true">
                    <p className="text-[13px] text-muted-foreground">
                      {searchLoading ? "Mencari tiket..." : "Memuat daftar tiket..."}
                    </p>
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-24 rounded-2xl bg-card border border-border animate-pulse"
                      />
                    ))}
                  </div>
                ) : listItems.length === 0 ? (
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
                        <article
                          key={t.id}
                          className="bg-card border border-border rounded-2xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:border-primary transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => setDetailCode(t.ticket_code)}
                            aria-label={`Buka detail ${t.ticket_code}: ${t.title}`}
                            className="flex flex-col gap-1 min-w-0 flex-1 text-left rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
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
                                    className="w-1.5 h-1.5 rounded-full bg-current"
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
                            {isWaitingStatus(t.status) ? (
                              <WaitingLine ticket={t} />
                            ) : (
                              <SubtasksLine ticket={t} />
                            )}
                            <p className="text-[13px] text-muted-foreground">
                              {t.requester_name || "Diri Sendiri"}
                            </p>
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                                onClick={() => setWaitingRequest({ ticket: t })}
                              >
                                Nunggu
                              </Button>
                            )}
                            {(isWaitingStatus(t.status) || isClosed) && (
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
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
            </>
          )}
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
        ticket={waitingRequest?.ticket ?? null}
        initialStatus={waitingRequest?.initialStatus}
        onClose={() => setWaitingRequest(null)}
        onConfirm={(t, result) =>
          quickPatch(
            t,
            result,
            `${t.ticket_code} pindah ke ${STATUS_LABEL[result.status]}.`
          )
        }
      />

      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initialTab={settingsTab}
      />
    </div>
  );
}

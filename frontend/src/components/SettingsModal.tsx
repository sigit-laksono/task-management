import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useToast } from "@/components/Toast";
import { Alert, Badge, Button, Modal } from "@/components/ui";
import { api, ApiError, type RuntimeSettings } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";

export type SettingsTab = "general" | "security" | "mcp";

const TABS: Array<{ key: SettingsTab; label: string }> = [
  { key: "general", label: "Umum & URL" },
  { key: "security", label: "Keamanan" },
  { key: "mcp", label: "Koneksi MCP" },
];

function SourceBadge({ source }: { source: "settings" | "env" | "auto" | "setup_required" }) {
  if (source === "settings") {
    return <Badge variant="soft">Disimpan di Settings</Badge>;
  }
  if (source === "auto") {
    return <Badge variant="soft">Auto-generated</Badge>;
  }
  if (source === "setup_required") {
    return <Badge variant="highlight-soft">Belum diatur</Badge>;
  }
  return <Badge variant="secondary">Dari .env</Badge>;
}

export function SettingsModal({
  open,
  onOpenChange,
  initialTab = "general",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: SettingsTab;
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [settings, setSettings] = useState<RuntimeSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // General tab state
  const [baseUrlInput, setBaseUrlInput] = useState("");
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Session secret rotation state
  const [confirmSessionRotate, setConfirmSessionRotate] = useState(false);
  const [rotatingSession, setRotatingSession] = useState(false);

  // MCP tab state
  const [showMcpToken, setShowMcpToken] = useState(false);
  const [copiedField, setCopiedField] = useState<"url" | "token" | "snippet" | null>(null);
  const [confirmMcpRotate, setConfirmMcpRotate] = useState(false);
  const [rotatingMcp, setRotatingMcp] = useState(false);
  const tabRefs = useRef<Partial<Record<SettingsTab, HTMLButtonElement | null>>>({});

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.owner.settings.get();
      setSettings(res.settings);
      setBaseUrlInput(res.settings.app_base_url);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Gagal memuat pengaturan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setUrlError(null);
    setPasswordError(null);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPasswords(false);
    setShowMcpToken(false);
    setConfirmMcpRotate(false);
    setConfirmSessionRotate(false);
    setCopiedField(null);
    void loadSettings();
  }, [open, initialTab, loadSettings]);

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const next = TABS[(index + delta + TABS.length) % TABS.length];
    if (next) {
      setActiveTab(next.key);
      tabRefs.current[next.key]?.focus();
    }
  }

  function copyValue(value: string, field: "url" | "token" | "snippet", label: string) {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    showToast(`${label} disalin.`);
    window.setTimeout(() => {
      setCopiedField((cur) => (cur === field ? null : cur));
    }, 1800);
  }

  async function handleSaveBaseUrl(e: FormEvent) {
    e.preventDefault();
    setUrlError(null);
    const trimmed = baseUrlInput.trim();
    if (!trimmed) {
      setUrlError("URL aplikasi wajib diisi.");
      return;
    }

    setSavingUrl(true);
    try {
      const res = await api.owner.settings.updateGeneral({ app_base_url: trimmed });
      setSettings(res.settings);
      setBaseUrlInput(res.settings.app_base_url);
      showToast("URL aplikasi diperbarui dan langsung aktif.");
    } catch (err) {
      setUrlError(err instanceof ApiError ? err.message : "Gagal menyimpan URL.");
    } finally {
      setSavingUrl(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError("Password saat ini wajib diisi.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password baru tidak cocok.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.owner.settings.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setSettings(res.settings);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password admin berhasil diperbarui.");
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : "Gagal mengubah password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRotateMcpToken() {
    setRotatingMcp(true);
    try {
      const res = await api.owner.settings.rotateMcpToken();
      setSettings(res.settings);
      setConfirmMcpRotate(false);
      setShowMcpToken(true);
      showToast("MCP Bearer Token baru aktif. Perbarui config AI Agent Anda.");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal memutar MCP token.");
    } finally {
      setRotatingMcp(false);
    }
  }

  async function handleRotateSessionSecret() {
    setRotatingSession(true);
    try {
      const res = await api.owner.settings.rotateSessionSecret();
      setSettings(res.settings);
      setConfirmSessionRotate(false);
      showToast("Session secret diputar. Sesi perangkat lain otomatis keluar.");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Gagal memutar session secret.");
    } finally {
      setRotatingSession(false);
    }
  }

  const browserOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const urlChanged =
    settings !== null && baseUrlInput.trim().replace(/\/+$/, "") !== settings.app_base_url;

  const maskedToken = settings
    ? `${settings.mcp_bearer_token.slice(0, 10)}••••••••••••${settings.mcp_bearer_token.slice(-4)}`
    : "";

  const mcpJsonSnippet = settings
    ? JSON.stringify(
        {
          mcpServers: {
            "personal-ticket-radar": {
              url: settings.mcp_endpoint_url,
              headers: {
                Authorization: `Bearer ${showMcpToken ? settings.mcp_bearer_token : "<MCP_BEARER_TOKEN>"}`,
              },
            },
          },
        },
        null,
        2
      )
    : "";

  const mcpCopySnippet = settings
    ? JSON.stringify(
        {
          mcpServers: {
            "personal-ticket-radar": {
              url: settings.mcp_endpoint_url,
              headers: {
                Authorization: `Bearer ${settings.mcp_bearer_token}`,
              },
            },
          },
        },
        null,
        2
      )
    : "";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Pengaturan Aplikasi"
      maxWidthClass="max-w-2xl"
      mobileBottomSheet
    >
      <div className="flex flex-col gap-5">
        <p className="text-[13px] text-muted-foreground -mt-2">
          Atur URL publik, password admin, dan token MCP langsung dari sini tanpa harus edit file{" "}
          <code className="font-mono text-[12px] px-1.5 py-0.5 rounded-sm bg-surface border border-border">
            .env
          </code>{" "}
          atau restart server.
        </p>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Kategori pengaturan"
          className="flex flex-wrap gap-1.5 p-1 rounded-2xl sm:rounded-full bg-secondary"
        >
          {TABS.map((tab, idx) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                ref={(el) => {
                  tabRefs.current[tab.key] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setActiveTab(tab.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "flex-1 min-w-[100px] min-h-11 md:min-h-0 px-3.5 py-2 md:py-1.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading && !settings ? (
          <div className="py-10 text-center text-[13px] text-muted-foreground">
            Memuat konfigurasi...
          </div>
        ) : loadError ? (
          <Alert variant="destructive" className="justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
              <span className="text-[13px]">{loadError}</span>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void loadSettings()}>
              Coba Lagi
            </Button>
          </Alert>
        ) : settings ? (
          <>
            {/* TAB 1: UMUM & URL */}
            {activeTab === "general" && (
              <div role="tabpanel" className="flex flex-col gap-4">
                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Globe size={16} className="text-primary shrink-0" aria-hidden="true" />
                      <h2 className="text-[14px] font-semibold">Public Base URL (APP_BASE_URL)</h2>
                    </div>
                    <SourceBadge source={settings.app_base_url_source} />
                  </div>

                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Dipakai untuk membuat link tracking publik (<span className="font-mono">/t/:token</span>)
                    dan alamat endpoint <span className="font-mono">/mcp</span>.
                  </p>

                  {urlError && (
                    <Alert variant="destructive">
                      <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                      <span className="text-[13px]">{urlError}</span>
                    </Alert>
                  )}

                  <form onSubmit={handleSaveBaseUrl} className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="settings-base-url" className="text-[12px] font-semibold text-muted-foreground">
                        Alamat URL Aplikasi
                      </label>
                      <input
                        id="settings-base-url"
                        type="url"
                        required
                        value={baseUrlInput}
                        onChange={(e) => setBaseUrlInput(e.target.value)}
                        placeholder="https://radar.domainanda.com"
                        className="w-full h-11 md:h-10 px-3.5 rounded-lg bg-card border border-input text-foreground font-mono text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {browserOrigin && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setBaseUrlInput(browserOrigin)}
                          disabled={baseUrlInput.trim().replace(/\/+$/, "") === browserOrigin}
                        >
                          Pakai URL browser ini ({browserOrigin})
                        </Button>
                      )}
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        disabled={savingUrl || !urlChanged}
                        className="ml-auto"
                      >
                        {savingUrl ? "Menyimpan..." : "Simpan URL"}
                      </Button>
                    </div>
                  </form>
                </section>

                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold">Konfigurasi Startup (.env Minimal)</h2>
                    {settings.updated_at && (
                      <span className="text-[11px] text-muted-foreground">
                        Diperbarui {formatRelativeTime(settings.updated_at).toLowerCase()}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Hanya koneksi database dan port proses server yang dibaca saat startup. Semua
                    rahasia keamanan dan URL di aplikasi ini dikelola dari database.
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-card border border-border px-3 py-2.5">
                      <dt className="text-[11px] font-semibold text-muted-foreground">NODE_ENV</dt>
                      <dd className="font-mono text-[13px] font-semibold text-foreground mt-0.5">
                        {settings.runtime.node_env}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-card border border-border px-3 py-2.5">
                      <dt className="text-[11px] font-semibold text-muted-foreground">PORT</dt>
                      <dd className="font-mono text-[13px] font-semibold text-foreground mt-0.5 tabular-nums">
                        {settings.runtime.port}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-card border border-border px-3 py-2.5 min-w-0">
                      <dt className="text-[11px] font-semibold text-muted-foreground">DATABASE</dt>
                      <dd
                        className="font-mono text-[13px] font-semibold text-foreground mt-0.5 truncate"
                        title={settings.runtime.database_target}
                      >
                        {settings.runtime.database_target}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            )}

            {/* TAB 2: KEAMANAN */}
            {activeTab === "security" && (
              <div role="tabpanel" className="flex flex-col gap-4">
                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck size={16} className="text-primary shrink-0" aria-hidden="true" />
                      <h2 className="text-[14px] font-semibold">Password Admin (ADMIN_PASSWORD)</h2>
                    </div>
                    <SourceBadge source={settings.admin_password_source} />
                  </div>

                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Password baru disimpan sebagai hash terenkripsi (<span className="font-mono">scrypt</span>)
                    di database dan langsung berlaku untuk login berikutnya.
                  </p>

                  {passwordError && (
                    <Alert variant="destructive">
                      <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                      <span className="text-[13px]">{passwordError}</span>
                    </Alert>
                  )}

                  <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="settings-current-pw" className="text-[12px] font-semibold text-muted-foreground">
                        Password Saat Ini
                      </label>
                      <div className="relative">
                        <input
                          id="settings-current-pw"
                          type={showPasswords ? "text" : "password"}
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Masukkan password yang sedang dipakai"
                          className="w-full h-11 md:h-10 pl-3.5 pr-11 rounded-lg bg-card border border-input text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasswords((v) => !v)}
                          aria-label="Tampilkan atau sembunyikan password"
                          aria-pressed={showPasswords}
                          className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {showPasswords ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label htmlFor="settings-new-pw" className="text-[12px] font-semibold text-muted-foreground">
                          Password Baru
                        </label>
                        <input
                          id="settings-new-pw"
                          type={showPasswords ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimal 8 karakter"
                          className="w-full h-11 md:h-10 px-3.5 rounded-lg bg-card border border-input text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label htmlFor="settings-confirm-pw" className="text-[12px] font-semibold text-muted-foreground">
                          Ulangi Password Baru
                        </label>
                        <input
                          id="settings-confirm-pw"
                          type={showPasswords ? "text" : "password"}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ketik ulang password baru"
                          className="w-full h-11 md:h-10 px-3.5 rounded-lg bg-card border border-input text-foreground text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" variant="ink" size="md" disabled={savingPassword}>
                        {savingPassword ? "Menyimpan..." : "Simpan Password Baru"}
                      </Button>
                    </div>
                  </form>
                </section>

                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold">Session Secret (SESSION_SECRET)</h2>
                    <SourceBadge source={settings.session_secret_source} />
                  </div>
                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Dipakai untuk menandatangani cookie login browser. Memutar secret akan langsung
                    mengeluarkan semua sesi di perangkat lain, sementara sesi Anda di browser ini tetap aktif.
                  </p>

                  {confirmSessionRotate ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-destructive-soft text-destructive-soft-foreground px-3.5 py-2.5">
                      <span className="text-[12px] font-medium">
                        Semua browser atau perangkat lain akan diminta login ulang.
                      </span>
                      <div className="flex items-center gap-2 ml-auto">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmSessionRotate(false)}
                          disabled={rotatingSession}
                        >
                          Batal
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => void handleRotateSessionSecret()}
                          disabled={rotatingSession}
                        >
                          {rotatingSession ? "Memutar..." : "Ya, Putar Secret"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmSessionRotate(true)}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        Putar Session Secret
                      </Button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 3: KONEKSI MCP */}
            {activeTab === "mcp" && (
              <div role="tabpanel" className="flex flex-col gap-4">
                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound size={16} className="text-primary shrink-0" aria-hidden="true" />
                      <h2 className="text-[14px] font-semibold">Bearer Token (MCP_BEARER_TOKEN)</h2>
                    </div>
                    <SourceBadge source={settings.mcp_token_source} />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] font-semibold text-muted-foreground">
                      Endpoint MCP Streamable HTTP
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="flex-1 min-w-0 truncate rounded-lg bg-card border border-border px-3 py-2 font-mono text-[12px] text-foreground">
                        {settings.mcp_endpoint_url}
                      </code>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => copyValue(settings.mcp_endpoint_url, "url", "Endpoint MCP")}
                      >
                        {copiedField === "url" ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                        {copiedField === "url" ? "Tersalin" : "Salin URL"}
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="settings-mcp-token" className="text-[12px] font-semibold text-muted-foreground">
                      Token Aktif
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="settings-mcp-token"
                        type="text"
                        readOnly
                        value={showMcpToken ? settings.mcp_bearer_token : maskedToken}
                        className="flex-1 min-w-0 h-11 md:h-9 px-3 rounded-lg bg-card border border-border font-mono text-[12px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowMcpToken((v) => !v)}
                        aria-pressed={showMcpToken}
                      >
                        {showMcpToken ? (
                          <EyeOff size={14} aria-hidden="true" />
                        ) : (
                          <Eye size={14} aria-hidden="true" />
                        )}
                        {showMcpToken ? "Sembunyikan" : "Lihat"}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => copyValue(settings.mcp_bearer_token, "token", "MCP Bearer Token")}
                      >
                        {copiedField === "token" ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Copy size={14} aria-hidden="true" />
                        )}
                        {copiedField === "token" ? "Tersalin" : "Salin Token"}
                      </Button>
                    </div>
                  </div>

                  {confirmMcpRotate ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-destructive-soft text-destructive-soft-foreground px-3.5 py-2.5">
                      <span className="text-[12px] font-medium">
                        Token lama langsung ditolak. AI Agent harus memakai token baru.
                      </span>
                      <div className="flex items-center gap-2 ml-auto">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmMcpRotate(false)}
                          disabled={rotatingMcp}
                        >
                          Batal
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => void handleRotateMcpToken()}
                          disabled={rotatingMcp}
                        >
                          {rotatingMcp ? "Membuat..." : "Ya, Generate Token Baru"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmMcpRotate(true)}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        Generate Token Baru
                      </Button>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl bg-surface border border-border p-4 sm:p-5 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold">Snippet Konfigurasi MCP Client</h2>
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      onClick={() => copyValue(mcpCopySnippet, "snippet", "Config JSON MCP")}
                    >
                      {copiedField === "snippet" ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                      {copiedField === "snippet" ? "Tersalin" : "Salin Config JSON"}
                    </Button>
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    Tempel ke konfigurasi MCP client Anda tanpa perlu membuka file <span className="font-mono">.env</span>.
                  </p>
                  <pre className="w-full overflow-x-auto rounded-xl bg-card border border-border p-3 font-mono text-[12px] leading-relaxed text-foreground">
                    {mcpJsonSnippet}
                  </pre>
                </section>
              </div>
            )}
          </>
        ) : null}
      </div>
    </Modal>
  );
}

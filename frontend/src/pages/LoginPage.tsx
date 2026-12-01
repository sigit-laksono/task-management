import { AlertCircle, CheckCircle2, Eye, EyeOff, Moon, Sun } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, BrandMark, Button } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useTheme } from "@/lib/theme";

export function LoginPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.auth
      .me()
      .then((res) => {
        if (res.authenticated) {
          navigate("/", { replace: true });
          return;
        }
        setSetupRequired(Boolean(res.setup_required));
      })
      .catch(() => {})
      .finally(() => setCheckingSetup(false));
  }, [navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (setupRequired) {
      if (password.length < 8) {
        setError("Password minimal 8 karakter.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Konfirmasi password tidak cocok.");
        return;
      }

      setSubmitting(true);
      try {
        await api.auth.setup(password);
        setSuccess(true);
        setTimeout(() => navigate("/", { replace: true }), 250);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Gagal terhubung ke server.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError("Password wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.login(password);
      setSuccess(true);
      setTimeout(() => navigate("/", { replace: true }), 250);
    } catch (err) {
      if (err instanceof ApiError && err.body.code === "SETUP_REQUIRED") {
        setSetupRequired(true);
        setPassword("");
        setConfirmPassword("");
        setError(null);
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Gagal terhubung ke server.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 relative bg-background text-foreground">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Ganti tema tampilan"
        className="absolute top-6 right-6 w-11 h-11 md:w-9 md:h-9 rounded-full bg-card border border-border text-foreground flex items-center justify-center hover:bg-accent active:opacity-80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      </button>

      <main className="w-full max-w-sm">
        <article className="bg-card text-foreground border border-border rounded-2xl p-8 shadow-panel flex flex-col gap-6">
          <header className="flex flex-col items-center text-center gap-2">
            <BrandMark size="lg" ringColor="border-card" />
            <div className="flex flex-col gap-1 mt-1">
              <h1 className="text-[20px] font-semibold tracking-[-0.02em]">
                Personal Ticket &amp; Opty Radar
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {setupRequired
                  ? "Setup awal · Buat password admin tanpa edit .env"
                  : "Single-owner workspace · Masuk untuk mulai triage"}
              </p>
            </div>
          </header>

          {error && (
            <Alert variant="destructive">
              <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
              <span className="text-[13px]">{error}</span>
            </Alert>
          )}

          {success && (
            <Alert variant="soft">
              <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
              <span className="text-[13px]">
                {setupRequired
                  ? "Password tersimpan, membuka dashboard..."
                  : "Berhasil masuk, membuka dashboard..."}
              </span>
            </Alert>
          )}

          {checkingSetup ? (
            <p className="text-center text-[13px] text-muted-foreground py-4">
              Memeriksa status sesi...
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-password" className="text-[13px] font-semibold">
                  {setupRequired ? "Password Admin Baru" : "Password"}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={setupRequired ? "Minimal 8 karakter" : "Masukkan password admin"}
                    autoFocus
                    className="w-full h-11 md:h-10 pl-4 pr-11 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Tampilkan atau sembunyikan password"
                    aria-pressed={showPw}
                    className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPw ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {setupRequired && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="admin-password-confirm" className="text-[13px] font-semibold">
                    Ulangi Password
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPw ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang password baru"
                    className="w-full h-11 md:h-10 px-4 rounded-lg bg-surface border border-input text-foreground text-[14px] focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              )}

              <Button type="submit" variant="ink" size="lg" className="w-full" disabled={submitting}>
                {submitting
                  ? setupRequired
                    ? "Menyimpan..."
                    : "Memeriksa..."
                  : setupRequired
                    ? "Simpan Password & Masuk"
                    : "Masuk ke Dashboard"}
              </Button>
            </form>
          )}
        </article>
      </main>
    </div>
  );
}

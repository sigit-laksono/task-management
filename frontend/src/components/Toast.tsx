import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastContextValue {
  /** With an action (e.g. Undo) the toast stays a little longer so there is time to click it. */
  showToast: (message: string, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_MS = 2400;
const TOAST_WITH_ACTION_MS = 6000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, action?: ToastAction) => {
    setToast({ message, action });
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(
      () => setToast(null),
      action ? TOAST_WITH_ACTION_MS : TOAST_MS
    );
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          role="status"
          className="dens-pop-in pointer-events-auto fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 z-[60] flex items-center gap-3 pl-5 pr-2 py-1.5 rounded-full bg-foreground text-card text-[13px] font-semibold shadow-raised max-w-[calc(100vw-2rem)]"
        >
          <span className="py-1 truncate">{toast.message}</span>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                const action = toast.action;
                setToast(null);
                action?.onClick();
              }}
              className="shrink-0 px-3 py-1 rounded-full bg-card/15 hover:bg-card/25 text-card font-semibold cursor-pointer"
            >
              {toast.action.label}
            </button>
          ) : (
            <span className="pr-3" />
          )}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

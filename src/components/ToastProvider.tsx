"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { clsx } from "clsx";

type ToastTone = "default" | "success" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((message: string, tone: ToastTone = "default") => {
    const id = nextIdRef.current++;
    setItems((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {items.length > 0 && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[max(4.5rem,env(safe-area-inset-bottom))] z-[75] flex flex-col items-center gap-2 px-4 lg:bottom-5 lg:items-end lg:px-6"
          aria-live="polite"
        >
          {items.map((item) => (
            <div
              key={item.id}
              className={clsx(
                "animate-page-enter pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border bg-surface-elevated/95 py-2.5 pr-2.5 pl-3.5 text-xs font-medium text-ink shadow-xl backdrop-blur-md",
                item.tone === "success"
                  ? "border-emerald-500/35"
                  : item.tone === "error"
                    ? "border-rose-500/35"
                    : "border-border-strong"
              )}
            >
              {item.tone === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
              ) : item.tone === "error" ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-accent" />
              )}
              <span className="leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="ml-1 rounded-md p-1 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

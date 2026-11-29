"use client";

import { AlertCircle, CheckCircle2, Info } from "lucide-react";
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

  const toast = useCallback((message: string, tone: ToastTone = "default") => {
    const id = nextIdRef.current++;
    setItems((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      {items.length > 0 && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[75] flex flex-col items-center gap-2 px-4"
          aria-live="polite"
        >
          {items.map((item) => (
            <div
              key={item.id}
              className={clsx(
                "animate-page-enter pointer-events-auto inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-xl backdrop-blur-md",
                item.tone === "success"
                  ? "border-emerald-500/35 bg-surface/95 text-emerald-500 dark:text-emerald-300"
                  : item.tone === "error"
                    ? "border-rose-500/35 bg-surface/95 text-rose-500 dark:text-rose-300"
                    : "border-border-strong bg-surface/95 text-ink"
              )}
            >
              {item.tone === "success" ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : item.tone === "error" ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
              )}
              <span>{item.message}</span>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

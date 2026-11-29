"use client";

import {
  Download,
  Flame,
  Loader2,
  Lock,
  Moon,
  Search,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { emitNavStart } from "@/lib/nav-events";

const emptySubscribe = () => () => {};

interface NavbarProps {
  streakDays?: number;
  totalDue?: number;
  authEnabled?: boolean;
  onOpenMix?: () => void;
  onOpenImport?: () => void;
  onOpenAi?: () => void;
  onOpenCommand?: () => void;
}

export function Navbar({
  streakDays = 0,
  totalDue = 0,
  authEnabled = false,
  onOpenMix,
  onOpenImport,
  onOpenAi,
  onOpenCommand,
}: NavbarProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const router = useRouter();
  const [locking, setLocking] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  async function handleLock() {
    setLocking(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      emitNavStart();
      router.push("/unlock");
      router.refresh();
    } finally {
      setLocking(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-80"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-strong bg-surface font-serif text-lg italic leading-none text-accent">
              R
            </span>
            <span className="font-serif text-xl tracking-tight">Recall</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:hidden">
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {totalDue} due
            </span>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
              <Flame className="h-3 w-3 text-amber-400" />
              {streakDays}d streak
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {totalDue} due
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {onOpenCommand && (
            <button
              type="button"
              onClick={onOpenCommand}
              className="hidden items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink md:inline-flex"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search decks</span>
              <kbd className="rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-tertiary">
                ⌘K
              </kbd>
            </button>
          )}

          {onOpenMix && (
            <button
              type="button"
              onClick={onOpenMix}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover sm:h-8"
              aria-label="Mix decks"
            >
              <Shuffle className="h-3.5 w-3.5 text-ink-secondary" />
              <span className="hidden sm:inline">Mix Decks</span>
            </button>
          )}

          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover sm:h-8"
              aria-label="Import cards"
            >
              <Download className="h-3.5 w-3.5 text-ink-secondary" />
              <span className="hidden sm:inline">Import</span>
            </button>
          )}

          {onOpenAi && (
            <button
              type="button"
              onClick={onOpenAi}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-2.5 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-90 sm:h-8"
              aria-label="AI Generate"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Generate</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:border-border-strong hover:text-ink sm:h-8 sm:w-8"
            aria-label="Toggle theme"
          >
            {mounted ? (
              resolvedTheme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )
            ) : (
              <span className="h-3.5 w-3.5" />
            )}
          </button>

          {authEnabled && (
            <button
              type="button"
              disabled={locking}
              onClick={handleLock}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50 sm:h-8 sm:w-8"
              title="Lock session"
              aria-label="Lock session"
            >
              {locking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

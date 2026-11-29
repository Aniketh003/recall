"use client";

import { clsx } from "clsx";
import {
  Download,
  Flame,
  LayoutGrid,
  Loader2,
  Lock,
  Moon,
  Plus,
  Search,
  Settings,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CommandPalette } from "@/components/CommandPalette";
import { usePreferences } from "@/components/PreferencesProvider";
import { ACCENT_META } from "@/lib/accents";
import type { SessionRole } from "@/lib/auth";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";

const emptySubscribe = () => () => {};

interface AppShellProps {
  decks: DeckSummary[];
  activeDeckId?: string;
  streakDays?: number;
  reviewedToday?: number;
  authEnabled?: boolean;
  sessionRole?: SessionRole;
  canUseAi?: boolean;
  onNewDeck?: () => void;
  onOpenMix?: () => void;
  onOpenImport?: () => void;
  onOpenAi?: () => void;
  children: ReactNode;
}

export function AppShell({
  decks,
  activeDeckId,
  streakDays = 0,
  reviewedToday,
  authEnabled = false,
  sessionRole = "owner",
  canUseAi = true,
  onNewDeck,
  onOpenMix,
  onOpenImport,
  onOpenAi,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { preferences } = usePreferences();
  const [commandOpen, setCommandOpen] = useState(false);
  const [locking, setLocking] = useState(false);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const totalDue = useMemo(
    () => decks.reduce((sum, d) => sum + d.dueCount, 0),
    [decks]
  );

  const isLibraryActive = pathname === "/";
  const isSettingsActive = pathname === "/settings";

  const goalPct =
    reviewedToday !== undefined
      ? Math.min(
          100,
          Math.round((reviewedToday / Math.max(1, preferences.dailyGoal)) * 100)
        )
      : 0;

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

  function navigateAction(action: "mix" | "import" | "ai" | "new") {
    emitNavStart();
    router.push(`/?action=${action}`);
  }

  const sidebarDecks = decks.slice(0, 10);

  return (
    <div className="min-h-screen bg-bg text-ink lg:flex">
      {/* Desktop Left Workspace Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface/60">
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between px-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-85"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-strong bg-surface-elevated font-serif text-lg italic leading-none text-accent shadow-xs">
              R
            </span>
            <span className="font-serif text-xl tracking-tight">Recall</span>
          </Link>

          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
            <Flame className="h-3 w-3 text-amber-400" />
            {streakDays}d
          </span>
        </div>

        {/* Command Search Trigger */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-bg/80 px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
            aria-label="Open command palette"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-ink-tertiary" />
              <span>Search &amp; commands</span>
            </span>
            <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-tertiary">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="space-y-0.5 px-2.5" aria-label="Primary workspace">
          <Link
            href="/"
            className={clsx(
              "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
              isLibraryActive
                ? "bg-surface-elevated text-ink shadow-2xs"
                : "text-ink-secondary hover:bg-surface-hover/70 hover:text-ink"
            )}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid
                className={clsx(
                  "h-3.5 w-3.5",
                  isLibraryActive ? "text-accent" : "text-ink-tertiary"
                )}
              />
              <span>Library</span>
            </span>
            {totalDue > 0 && (
              <span className="rounded-full bg-accent/15 px-1.5 py-0.2 font-mono text-[10px] font-medium text-accent tabular-nums">
                {totalDue}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() =>
              onOpenMix ? onOpenMix() : navigateAction("mix")
            }
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover/70 hover:text-ink"
          >
            <Shuffle className="h-3.5 w-3.5 text-ink-tertiary" />
            <span>Mix &amp; Shuffle</span>
          </button>

          {canUseAi && (
            <button
              type="button"
              onClick={() => (onOpenAi ? onOpenAi() : navigateAction("ai"))}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover/70 hover:text-ink"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span>AI Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenImport ? onOpenImport() : navigateAction("import")
            }
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover/70 hover:text-ink"
          >
            <Download className="h-3.5 w-3.5 text-ink-tertiary" />
            <span>Import (.apkg / Text)</span>
          </button>

          <Link
            href="/settings"
            className={clsx(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
              isSettingsActive
                ? "bg-surface-elevated text-ink shadow-2xs"
                : "text-ink-secondary hover:bg-surface-hover/70 hover:text-ink"
            )}
          >
            <Settings
              className={clsx(
                "h-3.5 w-3.5",
                isSettingsActive ? "text-accent" : "text-ink-tertiary"
              )}
            />
            <span>Settings</span>
          </Link>
        </nav>

        {/* Deck Quick List */}
        <div className="mt-5 flex min-h-0 flex-1 flex-col border-t border-border/80 pt-3">
          <div className="flex items-center justify-between px-4 pb-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
              Decks ({decks.length})
            </span>
            <button
              type="button"
              onClick={() =>
                onNewDeck ? onNewDeck() : navigateAction("new")
              }
              className="rounded-md p-1 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
              title="New Deck"
              aria-label="Create new deck"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            data-lenis-prevent
            className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3"
          >
            {sidebarDecks.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-ink-tertiary">
                No decks yet
              </p>
            ) : (
              sidebarDecks.map((deck) => {
                const accent = ACCENT_META[deck.accent];
                const isActive = activeDeckId === deck.id;
                return (
                  <Link
                    key={deck.id}
                    href={`/decks/${deck.id}`}
                    className={clsx(
                      "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors",
                      isActive
                        ? "bg-surface-elevated font-medium text-ink"
                        : "text-ink-secondary hover:bg-surface-hover/60 hover:text-ink"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={clsx(
                          "h-2 w-2 shrink-0 rounded-full",
                          accent.dot
                        )}
                      />
                      <span className="truncate">{deck.name}</span>
                    </span>
                    {deck.dueCount > 0 && (
                      <span className="shrink-0 font-mono text-[10px] text-ink-tertiary tabular-nums">
                        {deck.dueCount}
                      </span>
                    )}
                  </Link>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="border-t border-border p-3 space-y-2.5">
          {sessionRole === "guest" && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-bg/70 px-3 py-1.5 font-mono text-[10px] text-ink-secondary">
              <span>Access</span>
              <span className="rounded-full bg-surface-elevated px-2 py-0.5 text-ink">
                Guest
              </span>
            </div>
          )}

          {reviewedToday !== undefined && (
            <div className="rounded-lg border border-border bg-bg/70 px-3 py-2">
              <div className="flex items-center justify-between font-mono text-[10px] text-ink-secondary tabular-nums">
                <span>Daily goal</span>
                <span className="text-ink">
                  {reviewedToday} / {preferences.dailyGoal}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-300"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border bg-bg/70 px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
              aria-label="Toggle theme"
            >
              {mounted ? (
                resolvedTheme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    <span>Light mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    <span>Dark mode</span>
                  </>
                )
              ) : (
                <span className="h-3.5 w-16" />
              )}
            </button>

            {authEnabled && (
              <button
                type="button"
                disabled={locking}
                onClick={handleLock}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg/70 text-ink-secondary transition-colors hover:border-border-strong hover:text-ink disabled:opacity-50"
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
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile & Tablet Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-bg/90 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <Link href="/" className="flex items-center gap-2 text-ink">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-border-strong bg-surface font-serif text-lg italic leading-none text-accent">
                R
              </span>
              <span className="font-serif text-xl tracking-tight">Recall</span>
            </Link>
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {totalDue} due
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs text-ink-secondary transition-colors hover:text-ink"
              aria-label="Search decks and commands"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:text-ink"
              aria-label="Toggle theme"
            >
              {mounted ? (
                resolvedTheme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )
              ) : (
                <span className="h-4 w-4" />
              )}
            </button>

            {authEnabled && (
              <button
                type="button"
                disabled={locking}
                onClick={handleLock}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
                aria-label="Lock session"
              >
                {locking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 pb-20 lg:pb-0">{children}</div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className={clsx(
            "fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden",
            canUseAi ? "grid-cols-5" : "grid-cols-4"
          )}
        >
          <Link
            href="/"
            className={clsx(
              "flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors",
              isLibraryActive ? "text-accent" : "text-ink-secondary"
            )}
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Library</span>
          </Link>

          <button
            type="button"
            onClick={() => (onOpenMix ? onOpenMix() : navigateAction("mix"))}
            className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-medium text-ink-secondary transition-colors hover:text-ink"
          >
            <Shuffle className="h-4 w-4" />
            <span>Mix</span>
          </button>

          {canUseAi && (
            <button
              type="button"
              onClick={() => (onOpenAi ? onOpenAi() : navigateAction("ai"))}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-medium text-accent transition-opacity hover:opacity-85"
            >
              <Sparkles className="h-4 w-4" />
              <span>AI Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenImport ? onOpenImport() : navigateAction("import")
            }
            className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-medium text-ink-secondary transition-colors hover:text-ink"
          >
            <Download className="h-4 w-4" />
            <span>Import</span>
          </button>

          <Link
            href="/settings"
            className={clsx(
              "flex min-h-[56px] flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors",
              isSettingsActive ? "text-accent" : "text-ink-secondary"
            )}
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </Link>
        </nav>
      </div>

      <CommandPalette
        open={commandOpen}
        decks={decks}
        onClose={() => setCommandOpen(false)}
        onNewDeck={onNewDeck}
        onOpenMix={onOpenMix}
        onOpenImport={onOpenImport}
        onOpenAi={canUseAi ? onOpenAi : undefined}
      />
    </div>
  );
}

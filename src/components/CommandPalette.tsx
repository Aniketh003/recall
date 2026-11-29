"use client";

import { clsx } from "clsx";
import {
  ArrowRight,
  BookOpen,
  Download,
  FolderOpen,
  Moon,
  Plus,
  Search,
  Settings,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ACCENT_META } from "@/lib/accents";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";

interface CommandPaletteProps {
  open: boolean;
  decks: DeckSummary[];
  onClose: () => void;
  onNewDeck?: () => void;
  onOpenMix?: () => void;
  onOpenImport?: () => void;
  onOpenAi?: () => void;
}

interface PaletteItem {
  id: string;
  section: "actions" | "decks";
  label: string;
  hint?: string;
  dotClass?: string;
  icon: ReactNode;
  onSelect: () => void;
  secondaryAction?: {
    label: string;
    onSelect: () => void;
  };
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return <CommandPaletteInner {...props} />;
}

function CommandPaletteInner({
  decks,
  onClose,
  onNewDeck,
  onOpenMix,
  onOpenImport,
  onOpenAi,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  const dueDecks = useMemo(
    () => decks.filter((d) => d.dueCount > 0),
    [decks]
  );
  const totalDue = useMemo(
    () => dueDecks.reduce((sum, d) => sum + d.dueCount, 0),
    [dueDecks]
  );

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const actionItems: PaletteItem[] = [];

    if (totalDue > 0) {
      actionItems.push({
        id: "action-review-due",
        section: "actions",
        label: `Start reviewing ${totalDue} due card${totalDue === 1 ? "" : "s"}`,
        hint: dueDecks.length === 1 ? dueDecks[0].name : `${dueDecks.length} decks`,
        icon: <BookOpen className="h-4 w-4 text-accent" />,
        onSelect: () => {
          emitNavStart();
          onClose();
          if (dueDecks.length === 1) {
            router.push(`/decks/${dueDecks[0].id}/study`);
          } else {
            const ids = dueDecks.map((d) => d.id).join(",");
            router.push(`/study?decks=${ids}&mode=study&shuffle=0`);
          }
        },
      });
    }

    if (onNewDeck) {
      actionItems.push({
        id: "action-new-deck",
        section: "actions",
        label: "Create new deck",
        hint: "Library",
        icon: <Plus className="h-4 w-4 text-accent" />,
        onSelect: () => {
          onClose();
          onNewDeck();
        },
      });
    }

    if (onOpenMix) {
      actionItems.push({
        id: "action-mix",
        section: "actions",
        label: "Mix & shuffle multiple decks",
        hint: "Multi-deck study",
        icon: <Shuffle className="h-4 w-4 text-accent" />,
        onSelect: () => {
          onClose();
          onOpenMix();
        },
      });
    }

    if (onOpenAi) {
      actionItems.push({
        id: "action-ai",
        section: "actions",
        label: "Generate flashcards with Gemini AI",
        hint: "Topic · Notes · PDF",
        icon: <Sparkles className="h-4 w-4 text-accent" />,
        onSelect: () => {
          onClose();
          onOpenAi();
        },
      });
    }

    if (onOpenImport) {
      actionItems.push({
        id: "action-import",
        section: "actions",
        label: "Import Anki .apkg, TSV, CSV, or JSON",
        hint: "Package or text",
        icon: <Download className="h-4 w-4 text-ink-secondary" />,
        onSelect: () => {
          onClose();
          onOpenImport();
        },
      });
    }

    actionItems.push({
      id: "action-settings",
      section: "actions",
      label: "Open settings & study preferences",
      hint: "/settings",
      icon: <Settings className="h-4 w-4 text-ink-secondary" />,
      onSelect: () => {
        emitNavStart();
        onClose();
        router.push("/settings");
      },
    });

    actionItems.push({
      id: "action-theme",
      section: "actions",
      label:
        resolvedTheme === "dark"
          ? "Switch to Light theme"
          : "Switch to Dark theme",
      hint: "Appearance",
      icon:
        resolvedTheme === "dark" ? (
          <Sun className="h-4 w-4 text-ink-secondary" />
        ) : (
          <Moon className="h-4 w-4 text-ink-secondary" />
        ),
      onSelect: () => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
        onClose();
      },
    });

    const filteredActions = q
      ? actionItems.filter(
          (a) =>
            a.label.toLowerCase().includes(q) ||
            (a.hint?.toLowerCase().includes(q) ?? false)
        )
      : actionItems;

    const matchingDecks = decks.filter(
      (d) =>
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    );

    const deckItems: PaletteItem[] = matchingDecks.map((deck) => {
      const accent = ACCENT_META[deck.accent];
      return {
        id: `deck-${deck.id}`,
        section: "decks",
        label: deck.name,
        hint:
          deck.dueCount > 0
            ? `${deck.dueCount} due · ${deck.totalCards} cards`
            : `${deck.totalCards} cards`,
        dotClass: accent.dot,
        icon: <FolderOpen className="h-4 w-4 text-ink-secondary" />,
        onSelect: () => {
          emitNavStart();
          onClose();
          router.push(`/decks/${deck.id}`);
        },
        secondaryAction:
          deck.totalCards > 0
            ? {
                label: deck.dueCount > 0 ? "Study" : "Cram",
                onSelect: () => {
                  emitNavStart();
                  onClose();
                  router.push(
                    deck.dueCount > 0
                      ? `/decks/${deck.id}/study`
                      : `/decks/${deck.id}/study?mode=cram`
                  );
                },
              }
            : undefined,
      };
    });

    return [...filteredActions, ...deckItems];
  }, [
    decks,
    dueDecks,
    onClose,
    onNewDeck,
    onOpenAi,
    onOpenImport,
    onOpenMix,
    query,
    resolvedTheme,
    router,
    setTheme,
    totalDue,
  ]);

  const safeIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (items.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[safeIndex]?.onSelect();
    }
  }

  const actionsGroup = items.filter((i) => i.section === "actions");
  const decksGroup = items.filter((i) => i.section === "decks");

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-3 pt-16 backdrop-blur-xs sm:px-4 sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="animate-page-enter w-full max-w-lg overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-ink-tertiary" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to a deck or run an action..."
            className="w-full bg-transparent text-sm text-ink outline-hidden placeholder:text-ink-tertiary"
          />
          <kbd className="rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-tertiary">
            ESC
          </kbd>
        </div>

        <div data-lenis-prevent className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-ink-secondary">
              No matching decks or actions.
            </p>
          ) : (
            <>
              {actionsGroup.length > 0 && (
                <div>
                  <div className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                    Actions
                  </div>
                  {actionsGroup.map((item) => {
                    const globalIdx = items.indexOf(item);
                    const active = globalIdx === safeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        onClick={item.onSelect}
                        className={clsx(
                          "flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                          active ? "bg-surface-hover" : "hover:bg-surface-hover"
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span className="shrink-0">{item.icon}</span>
                          <span className="truncate text-sm text-ink">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {item.hint && (
                            <span className="hidden max-w-[160px] truncate font-mono text-[11px] text-ink-tertiary sm:inline">
                              {item.hint}
                            </span>
                          )}
                          {active && (
                            <ArrowRight className="h-3.5 w-3.5 text-accent" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {decksGroup.length > 0 && (
                <div className={actionsGroup.length > 0 ? "mt-2" : ""}>
                  <div className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                    Decks
                  </div>
                  {decksGroup.map((item) => {
                    const globalIdx = items.indexOf(item);
                    const active = globalIdx === safeIndex;
                    return (
                      <div
                        key={item.id}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        className={clsx(
                          "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors",
                          active ? "bg-surface-hover" : "hover:bg-surface-hover"
                        )}
                      >
                        <button
                          type="button"
                          onClick={item.onSelect}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          {item.dotClass && (
                            <span
                              className={clsx(
                                "h-2 w-2 shrink-0 rounded-full",
                                item.dotClass
                              )}
                            />
                          )}
                          <span className="truncate text-sm font-medium text-ink">
                            {item.label}
                          </span>
                          {item.hint && (
                            <span className="truncate font-mono text-[11px] text-ink-tertiary">
                              {item.hint}
                            </span>
                          )}
                        </button>
                        {item.secondaryAction && (
                          <button
                            type="button"
                            onClick={item.secondaryAction.onSelect}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent"
                          >
                            <BookOpen className="h-3 w-3 text-accent" />
                            {item.secondaryAction.label}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-bg/60 px-4 py-2 font-mono text-[10px] text-ink-tertiary">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-border bg-surface px-1">
                ↑↓
              </kbd>{" "}
              Navigate
            </span>
            <span>
              <kbd className="rounded border border-border bg-surface px-1">
                ↵
              </kbd>{" "}
              Open
            </span>
          </div>
          <span>
            <kbd className="rounded border border-border bg-surface px-1">
              Esc
            </kbd>{" "}
            Close
          </span>
        </div>
      </div>
    </div>
  );
}

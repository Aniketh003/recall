"use client";

import {
  BookOpen,
  Download,
  FolderOpen,
  Moon,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ACCENT_META } from "@/lib/accents";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";
import { clsx } from "clsx";

interface CommandPaletteProps {
  open: boolean;
  decks: DeckSummary[];
  onClose: () => void;
  onNewDeck: () => void;
  onOpenMix?: () => void;
  onOpenImport: () => void;
  onOpenAi: () => void;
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
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    );
  }, [decks, query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-ink-tertiary" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a deck or run an action..."
            className="w-full bg-transparent text-sm text-ink outline-hidden placeholder:text-ink-tertiary"
          />
          <kbd className="rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-tertiary">
            ESC
          </kbd>
        </div>

        <div
          data-lenis-prevent
          className="max-h-80 overflow-y-auto p-2"
        >
          <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
            Actions
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNewDeck();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover"
          >
            <Plus className="h-4 w-4 text-accent" />
            <span>Create new deck</span>
          </button>
          {onOpenMix && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMix();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover"
            >
              <Shuffle className="h-4 w-4 text-accent" />
              <span>Mix &amp; shuffle multiple decks</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenImport();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover"
          >
            <Download className="h-4 w-4 text-ink-secondary" />
            <span>Import cards (Anki TSV / CSV / JSON)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAi();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover"
          >
            <Sparkles className="h-4 w-4 text-accent" />
            <span>Generate flashcards with Gemini</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTheme(resolvedTheme === "dark" ? "light" : "dark");
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-hover"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4 text-ink-secondary" />
            ) : (
              <Moon className="h-4 w-4 text-ink-secondary" />
            )}
            <span>Switch color theme</span>
          </button>

          {filteredDecks.length > 0 && (
            <>
              <div className="mt-2 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                Decks
              </div>
              {filteredDecks.map((deck) => {
                const accent = ACCENT_META[deck.accent];
                return (
                  <div
                    key={deck.id}
                    className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors hover:bg-surface-hover"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        emitNavStart();
                        onClose();
                        router.push(`/decks/${deck.id}`);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={clsx("h-2 w-2 shrink-0 rounded-full", accent.dot)}
                      />
                      <span className="truncate text-sm font-medium text-ink">
                        {deck.name}
                      </span>
                      <span className="font-mono text-[11px] text-ink-tertiary">
                        {deck.totalCards} cards
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          emitNavStart();
                          onClose();
                          router.push(`/decks/${deck.id}/study`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-elevated px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-accent"
                      >
                        <BookOpen className="h-3 w-3" />
                        Study
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          emitNavStart();
                          onClose();
                          router.push(`/decks/${deck.id}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-ink-secondary transition-colors hover:text-ink"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Open
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

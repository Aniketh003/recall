"use client";

import {
  ArrowLeft,
  BookOpen,
  Download,
  Layers,
  Loader2,
  Pencil,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { CardEditModal } from "@/components/CardEditModal";
import { CardRenderer } from "@/components/CardRenderer";
import { DeckModal } from "@/components/DeckModal";
import { ImportModal } from "@/components/ImportModal";
import { Navbar } from "@/components/Navbar";
import { QuickAddBar } from "@/components/QuickAddBar";
import { useToast } from "@/components/ToastProvider";
import { ACCENT_META } from "@/lib/accents";
import { getCardStateLabel } from "@/lib/fsrs";
import {
  exportCardsToAnkiTsv,
  exportCardsToCsv,
  exportCardsToJson,
} from "@/lib/import-parser";
import type { DeckSummary, Flashcard } from "@/lib/types";
import { clsx } from "clsx";

interface DeckDetailViewProps {
  initialDeck: DeckSummary;
  initialCards: Flashcard[];
  allDecks: DeckSummary[];
  authEnabled: boolean;
}

type CardFilter = "all" | "due" | "new" | "mastered";

export function DeckDetailView({
  initialDeck,
  initialCards,
  allDecks,
  authEnabled,
}: DeckDetailViewProps) {
  const { toast } = useToast();
  const [deck, setDeck] = useState<DeckSummary>(initialDeck);
  const [cards, setCards] = useState<Flashcard[]>(initialCards);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null);

  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const accent = ACCENT_META[deck.accent];

  const refreshDeck = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/decks/${deck.id}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        deck: DeckSummary;
        cards: Flashcard[];
      };
      setDeck(data.deck);
      setCards(data.cards);
      setNowMs(Date.now());
    } finally {
      setRefreshing(false);
    }
  }, [deck.id]);

  async function handleDeleteCard(cardId: string) {
    setDeletingCardId(cardId);
    try {
      const res = await fetch(`/api/cards/${cardId}`, { method: "DELETE" });
      if (res.ok) {
        setCards((prev) => prev.filter((c) => c.id !== cardId));
        toast("Card deleted", "success");
        void refreshDeck();
      } else {
        toast("Failed to delete card", "error");
      }
    } catch {
      toast("Network error while deleting card", "error");
    } finally {
      setDeletingCardId(null);
    }
  }

  function triggerDownload(filename: string, content: string, mime: string) {
    setExportOpen(false);
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${filename}`, "success");
  }

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === "new" && !(c.state === 0 && c.reps === 0)) return false;
      if (
        filter === "due" &&
        !(
          (c.state === 0 && c.reps === 0) ||
          new Date(c.due).getTime() <= nowMs
        )
      ) {
        return false;
      }
      if (filter === "mastered" && !(c.state === 2 && c.scheduledDays >= 7)) {
        return false;
      }
      if (!q) return true;
      return (
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cards, search, filter, nowMs]);

  const safeSlug = deck.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "deck";

  return (
    <div className="min-h-screen bg-bg text-ink">
      <Navbar
        totalDue={deck.dueCount}
        authEnabled={authEnabled}
        onOpenImport={() => setImportOpen(true)}
        onOpenAi={() => setAiOpen(true)}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-secondary transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Decks
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <span className={clsx("h-3 w-3 shrink-0 rounded-full", accent.dot)} />
              <h1 className="font-serif text-3xl tracking-tight sm:text-4xl">
                {deck.name}
              </h1>
              <span className="whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                {cards.length} cards
              </span>
              {refreshing && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
            </div>

            {deck.description && (
              <p className="max-w-2xl text-sm text-ink-secondary">
                {deck.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/decks/${deck.id}/study`}
              className={clsx(
                "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-medium transition-opacity hover:opacity-90",
                cards.length === 0
                  ? "pointer-events-none bg-surface-elevated text-ink-tertiary opacity-50"
                  : "bg-accent text-white"
              )}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Study Due ({deck.dueCount})
            </Link>

            <Link
              href={`/decks/${deck.id}/study?mode=cram`}
              className={clsx(
                "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover",
                cards.length === 0 && "pointer-events-none opacity-50"
              )}
            >
              <Layers className="h-3.5 w-3.5 text-ink-secondary" />
              Cram All
            </Link>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-hover"
            >
              <Upload className="h-3.5 w-3.5 text-ink-secondary" />
              Import
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-hover"
              >
                <Download className="h-3.5 w-3.5 text-ink-secondary" />
                Export
              </button>
              {exportOpen && (
                <div className="absolute right-0 z-20 mt-1.5 w-44 rounded-xl border border-border bg-surface-elevated p-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `${safeSlug}.json`,
                        exportCardsToJson(deck.name, deck.description, cards),
                        "application/json"
                      )
                    }
                    className="block w-full rounded-lg px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                  >
                    JSON (.json)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `${safeSlug}.tsv`,
                        exportCardsToAnkiTsv(cards),
                        "text/tab-separated-values"
                      )
                    }
                    className="block w-full rounded-lg px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                  >
                    Anki Plain Text (.tsv)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `${safeSlug}.csv`,
                        exportCardsToCsv(cards),
                        "text/csv"
                      )
                    }
                    className="block w-full rounded-lg px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                  >
                    Spreadsheet (.csv)
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-ink hover:border-accent/60"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              AI Cards
            </button>

            <button
              type="button"
              onClick={() => setDeckModalOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface text-ink-secondary hover:text-ink"
              title="Deck settings"
              aria-label="Deck settings"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Quick-Add */}
        <QuickAddBar
          deckId={deck.id}
          onCardAdded={(card) => {
            setCards((prev) => [card, ...prev]);
            toast("Card added", "success");
            void refreshDeck();
          }}
        />

        {/* Search & Filter */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search front, back, or #tag..."
              className="w-full rounded-xl border border-border bg-surface py-2 pr-3 pl-9 text-sm text-ink outline-hidden focus:border-accent"
            />
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "due", label: "Due" },
                { id: "new", label: "New" },
                { id: "mastered", label: "Mastered" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={clsx(
                  "rounded-lg px-3 py-1 text-xs font-medium transition-colors",
                  filter === pill.id
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card List */}
        {filteredCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-surface/50 px-6 py-14 text-center">
            <p className="font-serif text-2xl text-ink">
              {cards.length === 0
                ? "This deck has no cards yet"
                : "No cards match your search"}
            </p>
            <p className="mt-1.5 text-sm text-ink-secondary">
              Use Quick Add above, Import an Anki `.txt`/`.csv` file, or generate
              cards with Gemini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
            {filteredCards.map((card) => {
              const badge = getCardStateLabel(card);
              const badgeStyle =
                badge.tone === "new"
                  ? "border-sky-500/30 bg-sky-500/10 text-sky-500 dark:text-sky-300"
                  : badge.tone === "due"
                    ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-500 dark:text-indigo-300"
                    : badge.tone === "mastered"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500 dark:text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-500 dark:text-amber-300";

              return (
                <div
                  key={card.id}
                  className={clsx(
                    "group grid grid-cols-1 gap-4 p-4 transition-all hover:bg-surface-elevated/40 md:grid-cols-[1fr_1fr_auto]",
                    deletingCardId === card.id && "pointer-events-none opacity-50"
                  )}
                >
                  <div className="min-w-0">
                    <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                      Front
                    </span>
                    <CardRenderer content={card.front} side="front" compact />
                  </div>

                  <div className="min-w-0 border-t border-border pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
                    <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                      Back
                    </span>
                    <CardRenderer content={card.back} side="back" compact />
                  </div>

                  <div className="flex items-center justify-between gap-3 md:flex-col md:items-end">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={clsx(
                          "whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium",
                          badgeStyle
                        )}
                      >
                        {badge.label}
                      </span>
                      {card.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingCard(card)}
                        className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                        aria-label="Edit card"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingCardId === card.id}
                        onClick={() => void handleDeleteCard(card.id)}
                        className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                        aria-label="Delete card"
                      >
                        {deletingCardId === card.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <CardEditModal
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSaved={(updated) => {
          setCards((prev) =>
            prev.map((c) => (c.id === updated.id ? updated : c))
          );
          toast("Card updated", "success");
          void refreshDeck();
        }}
      />

      <DeckModal
        open={deckModalOpen}
        initialDeck={deck}
        onClose={() => setDeckModalOpen(false)}
        onSaved={(updated) => {
          setDeck(updated);
          toast("Deck updated", "success");
        }}
      />

      <ImportModal
        open={importOpen}
        decks={allDecks}
        defaultDeckId={deck.id}
        onClose={() => setImportOpen(false)}
        onImported={(_deckId, insertedCount) => {
          toast(
            `Imported ${insertedCount} card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          void refreshDeck();
        }}
      />

      <AiGeneratorDrawer
        open={aiOpen}
        decks={allDecks}
        defaultDeckId={deck.id}
        onClose={() => setAiOpen(false)}
        onSaved={(_deckId, insertedCount) => {
          toast(
            `Added ${insertedCount} AI card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          void refreshDeck();
        }}
      />
    </div>
  );
}

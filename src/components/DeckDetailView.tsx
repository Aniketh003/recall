"use client";

import { clsx } from "clsx";
import {
  BookOpen,
  ChevronRight,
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
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { AppShell } from "@/components/AppShell";
import { CardEditModal } from "@/components/CardEditModal";
import { CardRenderer } from "@/components/CardRenderer";
import { DeckModal } from "@/components/DeckModal";
import { ImportModal } from "@/components/ImportModal";
import { MixDecksModal } from "@/components/MixDecksModal";
import { QuickAddBar } from "@/components/QuickAddBar";
import { useToast } from "@/components/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Input";
import { ACCENT_META } from "@/lib/accents";
import type { SessionRole } from "@/lib/auth";
import { getCardStateLabel } from "@/lib/fsrs";
import {
  exportCardsToAnkiTsv,
  exportCardsToCsv,
  exportCardsToJson,
} from "@/lib/import-parser";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary, Flashcard } from "@/lib/types";

interface DeckDetailViewProps {
  initialDeck: DeckSummary;
  initialCards: Flashcard[];
  allDecks: DeckSummary[];
  streakDays: number;
  reviewedToday: number;
  authEnabled: boolean;
  sessionRole?: SessionRole;
  canUseAi?: boolean;
}

type CardFilter = "all" | "due" | "new" | "mastered";
type CardSort = "due" | "newest" | "oldest";

export function DeckDetailView({
  initialDeck,
  initialCards,
  allDecks,
  streakDays,
  reviewedToday,
  authEnabled,
  sessionRole = "owner",
  canUseAi = true,
}: DeckDetailViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [deck, setDeck] = useState<DeckSummary>(initialDeck);
  const [decksList, setDecksList] = useState<DeckSummary[]>(allDecks);
  const [cards, setCards] = useState<Flashcard[]>(initialCards);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [sort, setSort] = useState<CardSort>("due");
  const [refreshing, setRefreshing] = useState(false);
  const [quickAddExpanded, setQuickAddExpanded] = useState(
    initialCards.length === 0
  );

  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [confirmDeleteCard, setConfirmDeleteCard] = useState<Flashcard | null>(
    null
  );
  const [deletingCard, setDeletingCard] = useState(false);

  const [deckModalMode, setDeckModalMode] = useState<"edit" | "new" | null>(
    null
  );
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [mixOpen, setMixOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const exportRef = useRef<HTMLDivElement | null>(null);

  const accent = ACCENT_META[deck.accent];

  useEffect(() => {
    if (!exportOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (
        exportRef.current &&
        e.target instanceof Node &&
        !exportRef.current.contains(e.target)
      ) {
        setExportOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setExportOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportOpen]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === "n"
      ) {
        e.preventDefault();
        setQuickAddExpanded(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const refreshDeck = useCallback(async () => {
    setRefreshing(true);
    try {
      const [detailRes, decksRes] = await Promise.all([
        fetch(`/api/decks/${deck.id}`),
        fetch("/api/decks"),
      ]);
      if (detailRes.ok) {
        const data = (await detailRes.json()) as {
          deck: DeckSummary;
          cards: Flashcard[];
        };
        setDeck(data.deck);
        setCards(data.cards);
        setNowMs(Date.now());
      }
      if (decksRes.ok) {
        const d = (await decksRes.json()) as { decks: DeckSummary[] };
        setDecksList(d.decks);
      }
    } finally {
      setRefreshing(false);
    }
  }, [deck.id]);

  async function executeDeleteCard() {
    if (!confirmDeleteCard) return;
    const targetId = confirmDeleteCard.id;
    setDeletingCard(true);
    try {
      const res = await fetch(`/api/cards/${targetId}`, { method: "DELETE" });
      if (res.ok) {
        setCards((prev) => prev.filter((c) => c.id !== targetId));
        setConfirmDeleteCard(null);
        toast("Card deleted", "success");
        void refreshDeck();
      } else {
        toast("Failed to delete card", "error");
      }
    } catch {
      toast("Network error while deleting card", "error");
    } finally {
      setDeletingCard(false);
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

  const filterCounts = useMemo(() => {
    let dueCount = 0;
    let newCount = 0;
    let masteredCount = 0;
    for (const c of cards) {
      if (c.state === 0 && c.reps === 0) {
        newCount++;
        dueCount++;
      } else {
        if (new Date(c.due).getTime() <= nowMs) dueCount++;
        if (c.state === 2 && c.scheduledDays >= 7) masteredCount++;
      }
    }
    return {
      all: cards.length,
      due: dueCount,
      new: newCount,
      mastered: masteredCount,
    };
  }, [cards, nowMs]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = cards.filter((c) => {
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

    return [...filtered].sort((a, b) => {
      if (sort === "newest") {
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (sort === "oldest") {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return a.due.localeCompare(b.due);
    });
  }, [cards, search, filter, sort, nowMs]);

  const total = Math.max(1, deck.totalCards);
  const masteredPct = Math.round((deck.masteredCount / total) * 100);
  const learningPct = Math.round((deck.learningCount / total) * 100);

  const safeSlug =
    deck.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "deck";

  return (
    <AppShell
      decks={decksList}
      activeDeckId={deck.id}
      streakDays={streakDays}
      reviewedToday={reviewedToday}
      authEnabled={authEnabled}
      sessionRole={sessionRole}
      canUseAi={canUseAi}
      onNewDeck={() => setDeckModalMode("new")}
      onOpenMix={() => setMixOpen(true)}
      onOpenImport={() => setImportOpen(true)}
      onOpenAi={canUseAi ? () => setAiOpen(true) : undefined}
    >
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {/* Header */}
        <section className="space-y-4 border-b border-border pb-6">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-tertiary"
          >
            <Link href="/" className="transition-colors hover:text-ink">
              Library
            </Link>
            <ChevronRight className="h-3 w-3" />
            <span className="truncate text-ink-secondary">{deck.name}</span>
          </nav>

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={clsx("h-3 w-3 shrink-0 rounded-full", accent.dot)}
                />
                <h1 className="font-serif text-3xl tracking-tight text-ink sm:text-4xl">
                  {deck.name}
                </h1>
                {refreshing && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Syncing
                  </span>
                )}
              </div>

              {deck.description && (
                <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
                  {deck.description}
                </p>
              )}

              {/* Compact Deck Mastery Strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
                <span>
                  <strong className="font-semibold text-ink">
                    {cards.length}
                  </strong>{" "}
                  {cards.length === 1 ? "card" : "cards"}
                </span>
                <span>
                  <strong className="font-semibold text-accent">
                    {deck.dueCount}
                  </strong>{" "}
                  due
                </span>
                <span>
                  <strong className="font-semibold text-ink">
                    {deck.newCount}
                  </strong>{" "}
                  new
                </span>
                <span>
                  <strong className="font-semibold text-ink">
                    {deck.masteredCount}
                  </strong>{" "}
                  mastered
                </span>
                {cards.length > 0 && (
                  <span className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-surface-elevated sm:inline-flex">
                    <span
                      className={clsx("h-full", accent.bar)}
                      style={{ width: `${masteredPct}%` }}
                    />
                    <span
                      className="h-full bg-ink-tertiary/45"
                      style={{ width: `${learningPct}%` }}
                    />
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/decks/${deck.id}/study`}
                className={clsx(
                  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-medium transition-colors",
                  cards.length === 0
                    ? "pointer-events-none bg-surface-elevated text-ink-tertiary opacity-45"
                    : deck.dueCount > 0
                      ? "bg-accent-strong text-white shadow-xs hover:opacity-92"
                      : "border border-border bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                )}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Study Due ({deck.dueCount})
              </Link>

              <Link
                href={`/decks/${deck.id}/study?mode=cram`}
                className={clsx(
                  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors",
                  cards.length === 0
                    ? "pointer-events-none border border-border bg-surface text-ink-tertiary opacity-45"
                    : deck.dueCount === 0
                      ? "bg-ink text-bg hover:opacity-90"
                      : "border border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-hover"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                Cram All
              </Link>

              <Button
                variant="secondary"
                size="md"
                leftIcon={<Download className="h-3.5 w-3.5 text-ink-secondary" />}
                onClick={() => setImportOpen(true)}
              >
                Import
              </Button>

              <div ref={exportRef} className="relative">
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Upload className="h-3.5 w-3.5 text-ink-secondary" />}
                  onClick={() => setExportOpen((v) => !v)}
                >
                  Export
                </Button>
                {exportOpen && (
                  <div className="animate-page-enter absolute right-0 z-20 mt-1.5 w-48 rounded-lg border border-border-strong bg-surface-elevated p-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `${safeSlug}.json`,
                          exportCardsToJson(deck.name, deck.description, cards),
                          "application/json"
                        )
                      }
                      className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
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
                      className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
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
                      className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                    >
                      Spreadsheet (.csv)
                    </button>
                  </div>
                )}
              </div>

              {canUseAi && (
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
                  onClick={() => setAiOpen(true)}
                >
                  AI Cards
                </Button>
              )}

              <Button
                variant="secondary"
                size="icon"
                className="h-9 w-9"
                onClick={() => setDeckModalMode("edit")}
                title="Deck settings"
                aria-label="Deck settings"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </section>

        {/* Inline Quick-Add */}
        <QuickAddBar
          deckId={deck.id}
          expanded={quickAddExpanded}
          onExpandedChange={setQuickAddExpanded}
          onCardAdded={(card) => {
            setCards((prev) => [card, ...prev]);
            toast("Card added", "success");
            void refreshDeck();
          }}
        />

        {/* Search, Filters & Sort */}
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search front, back, or #tag..."
                className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-8 text-xs text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent"
              />
            </div>

            <div className="inline-flex w-fit rounded-lg border border-border bg-surface p-0.5">
              {(
                [
                  { id: "all", label: "All", count: filterCounts.all },
                  { id: "due", label: "Due", count: filterCounts.due },
                  { id: "new", label: "New", count: filterCounts.new },
                  {
                    id: "mastered",
                    label: "Mastered",
                    count: filterCounts.mastered,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    filter === pill.id
                      ? "bg-surface-elevated text-ink shadow-2xs"
                      : "text-ink-secondary hover:text-ink"
                  )}
                >
                  <span>{pill.label}</span>
                  <span className="font-mono text-[10px] text-ink-tertiary tabular-nums">
                    {pill.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={sort}
              onChange={(e) => setSort(e.target.value as CardSort)}
              className="h-9"
              aria-label="Sort cards"
            >
              <option value="due">Sort: Due soonest</option>
              <option value="newest">Sort: Newest first</option>
              <option value="oldest">Sort: Oldest first</option>
            </Select>
          </div>
        </div>

        {/* Card List */}
        {filteredCards.length === 0 ? (
          cards.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="This deck has no cards yet"
              description={
                canUseAi
                  ? "Add cards above with Markdown, Cloze, or diagrams, import an Anki .apkg/.tsv/.csv file, or generate cards with Gemini."
                  : "Add cards above with Markdown, Cloze, or diagrams, or import an Anki .apkg, .txt, .tsv, .csv, or .json file."
              }
              actions={
                <>
                  <Button
                    variant={canUseAi ? "secondary" : "accent"}
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => setImportOpen(true)}
                  >
                    Import .apkg / Text
                  </Button>
                  {canUseAi && (
                    <Button
                      variant="accent"
                      size="sm"
                      leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                      onClick={() => setAiOpen(true)}
                    >
                      Generate with AI
                    </Button>
                  )}
                </>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching cards"
              description="No cards match your current search or filter."
              actions={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          )
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {filteredCards.map((card) => {
              const badge = getCardStateLabel(card);
              const badgeVariant =
                badge.tone === "new"
                  ? "info"
                  : badge.tone === "due"
                    ? "accent"
                    : badge.tone === "mastered"
                      ? "success"
                      : "warning";

              return (
                <div
                  key={card.id}
                  className="group grid grid-cols-1 gap-4 p-4 transition-colors hover:bg-surface-elevated/35 md:grid-cols-[1fr_1fr_auto]"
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
                      <Badge variant={badgeVariant}>{badge.label}</Badge>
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
                        title="Edit card"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCard(card)}
                        className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-rose-500/10 hover:text-rose-500 dark:hover:text-rose-400"
                        aria-label="Delete card"
                        title="Delete card"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
        open={deckModalMode !== null}
        initialDeck={deckModalMode === "edit" ? deck : null}
        onClose={() => setDeckModalMode(null)}
        onSaved={(saved) => {
          if (deckModalMode === "edit") {
            setDeck(saved);
            toast("Deck updated", "success");
            void refreshDeck();
          } else {
            toast(`Created "${saved.name}"`, "success");
            emitNavStart();
            router.push(`/decks/${saved.id}`);
          }
        }}
      />

      <ImportModal
        open={importOpen}
        decks={decksList}
        defaultDeckId={deck.id}
        onClose={() => setImportOpen(false)}
        onImported={(importedDeckId, insertedCount) => {
          toast(
            `Imported ${insertedCount} card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          if (importedDeckId !== deck.id) {
            emitNavStart();
            router.push(`/decks/${importedDeckId}`);
          } else {
            void refreshDeck();
          }
        }}
      />

      {canUseAi && (
        <AiGeneratorDrawer
          open={aiOpen}
          decks={decksList}
          defaultDeckId={deck.id}
          onClose={() => setAiOpen(false)}
          onSaved={(savedDeckId, insertedCount) => {
            toast(
              `Added ${insertedCount} AI card${insertedCount === 1 ? "" : "s"}`,
              "success"
            );
            if (savedDeckId !== deck.id) {
              emitNavStart();
              router.push(`/decks/${savedDeckId}`);
            } else {
              void refreshDeck();
            }
          }}
        />
      )}

      <MixDecksModal
        open={mixOpen}
        decks={decksList}
        onClose={() => setMixOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteCard)}
        onClose={() => setConfirmDeleteCard(null)}
        onConfirm={executeDeleteCard}
        loading={deletingCard}
        tone="danger"
        title="Delete Card"
        confirmLabel="Delete Card"
        description="Remove this flashcard and its scheduling history from the deck? This action cannot be undone."
      />
    </AppShell>
  );
}

"use client";

import { clsx } from "clsx";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  Layers,
  Loader2,
  Pencil,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { AppShell } from "@/components/AppShell";
import { CardEditModal } from "@/components/CardEditModal";
import { CardRenderer } from "@/components/CardRenderer";
import { DeckModal } from "@/components/DeckModal";
import { FolderTree } from "@/components/FolderTree";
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
import type { DeckFolderNode, DeckSummary, Flashcard } from "@/lib/types";

function findFolderNode(
  nodes: DeckFolderNode[],
  targetPath: string
): DeckFolderNode | null {
  for (const node of nodes) {
    if (node.path === targetPath) return node;
    if (node.children.length > 0) {
      const found = findFolderNode(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
}

interface DeckDetailViewProps {
  initialDeck: DeckSummary;
  initialCards: Flashcard[];
  initialTotalMatching: number;
  initialNextOffset: number;
  initialHasMore: boolean;
  initialSubdeck?: string | null;
  allDecks: DeckSummary[];
  streakDays: number;
  reviewedToday: number;
  authEnabled: boolean;
  sessionRole?: SessionRole;
  canUseAi?: boolean;
}

type CardFilter = "all" | "due" | "new" | "mastered";
type CardSort = "due" | "newest" | "oldest";

const PAGE_LIMIT = 24;

export function DeckDetailView({
  initialDeck,
  initialCards,
  initialTotalMatching,
  initialNextOffset,
  initialHasMore,
  initialSubdeck = null,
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
  const [totalMatching, setTotalMatching] = useState(initialTotalMatching);
  const [nextOffset, setNextOffset] = useState(initialNextOffset);
  const [hasMore, setHasMore] = useState(initialHasMore);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [sort, setSort] = useState<CardSort>("due");
  const [selectedSubdeck, setSelectedSubdeck] = useState<string | null>(
    initialSubdeck
  );
  const [foldersOpen, setFoldersOpen] = useState(
    () => Boolean(initialDeck.folders && initialDeck.folders.length > 0)
  );
  const [showDetailedCards, setShowDetailedCards] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [loadingQuery, setLoadingQuery] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [quickAddExpanded, setQuickAddExpanded] = useState(
    initialDeck.totalCards === 0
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

  const exportRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
      abortRef.current?.abort();
    };
  }, []);

  const fetchCardsPage = useCallback(
    async ({
      qVal,
      filterVal,
      sortVal,
      subdeckVal,
      includeCardsVal,
      offsetVal,
      append,
      isRefresh,
    }: {
      qVal: string;
      filterVal: CardFilter;
      sortVal: CardSort;
      subdeckVal?: string | null;
      includeCardsVal?: boolean;
      offsetVal: number;
      append: boolean;
      isRefresh?: boolean;
    }) => {
      if (!append) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      if (!append) {
        abortRef.current = controller;
      }

      if (append) setLoadingMore(true);
      else if (isRefresh) setRefreshing(true);
      else setLoadingQuery(true);

      try {
        const effectiveIncludeCards = includeCardsVal ?? showDetailedCards;
        const params = new URLSearchParams({
          offset: String(offsetVal),
          limit: String(PAGE_LIMIT),
          sort: sortVal,
        });
        if (!effectiveIncludeCards) params.set("includeCards", "false");
        if (qVal.trim()) params.set("q", qVal.trim());
        if (filterVal !== "all") params.set("filter", filterVal);
        const effectiveSubdeck =
          subdeckVal === undefined ? selectedSubdeck : subdeckVal;
        if (effectiveSubdeck) params.set("subdeck", effectiveSubdeck);

        const res = await fetch(
          `/api/decks/${deck.id}?${params.toString()}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;

        const data = (await res.json()) as {
          deck: DeckSummary;
          cards: Flashcard[];
          totalMatching: number;
          nextOffset: number;
          hasMore: boolean;
        };

        setDeck(data.deck);
        setTotalMatching(data.totalMatching);
        setNextOffset(data.nextOffset);
        setHasMore(data.hasMore);

        if (!effectiveIncludeCards) {
          return;
        }

        if (append) {
          setCards((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            const next = [...prev];
            for (const item of data.cards) {
              if (!seen.has(item.id)) next.push(item);
            }
            return next;
          });
        } else {
          setCards(data.cards);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        toast("Failed to load cards", "error");
      } finally {
        if (append) setLoadingMore(false);
        else if (isRefresh) setRefreshing(false);
        else setLoadingQuery(false);
      }
    },
    [deck.id, selectedSubdeck, showDetailedCards, toast]
  );

  const refreshDeck = useCallback(async () => {
    const [, decksRes] = await Promise.all([
      fetchCardsPage({
        qVal: search,
        filterVal: filter,
        sortVal: sort,
        subdeckVal: selectedSubdeck,
        includeCardsVal: showDetailedCards,
        offsetVal: 0,
        append: false,
        isRefresh: true,
      }),
      fetch("/api/decks"),
    ]);
    if (decksRes.ok) {
      const d = (await decksRes.json()) as { decks: DeckSummary[] };
      setDecksList(d.decks);
    }
  }, [fetchCardsPage, filter, search, selectedSubdeck, showDetailedCards, sort]);

  function handleSelectSubdeck(nextSubdeck: string | null) {
    setSelectedSubdeck(nextSubdeck);
    if (typeof window !== "undefined") {
      const nextUrl = nextSubdeck
        ? `/decks/${deck.id}?subdeck=${encodeURIComponent(nextSubdeck)}`
        : `/decks/${deck.id}`;
      window.history.replaceState(null, "", nextUrl);
    }
    if (showDetailedCards) {
      void fetchCardsPage({
        qVal: search,
        filterVal: filter,
        sortVal: sort,
        subdeckVal: nextSubdeck,
        includeCardsVal: true,
        offsetVal: 0,
        append: false,
      });
    } else {
      const folderCount = nextSubdeck
        ? (findFolderNode(deck.folders ?? [], nextSubdeck)?.totalCards ?? 0)
        : deck.totalCards;
      setTotalMatching(folderCount);
    }
  }

  function handleShowDetailedCards() {
    setShowDetailedCards(true);
    void fetchCardsPage({
      qVal: search,
      filterVal: filter,
      sortVal: sort,
      subdeckVal: selectedSubdeck,
      includeCardsVal: true,
      offsetVal: 0,
      append: false,
    });
  }

  function handleHideDetailedCards() {
    setShowDetailedCards(false);
    setCards([]);
    setNextOffset(0);
    setHasMore(totalMatching > 0);
  }

  function handleSearchChange(nextSearch: string) {
    setSearch(nextSearch);
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = window.setTimeout(() => {
      void fetchCardsPage({
        qVal: nextSearch,
        filterVal: filter,
        sortVal: sort,
        subdeckVal: selectedSubdeck,
        offsetVal: 0,
        append: false,
      });
    }, 250);
  }

  function handleFilterChange(nextFilter: CardFilter) {
    setFilter(nextFilter);
    void fetchCardsPage({
      qVal: search,
      filterVal: nextFilter,
      sortVal: sort,
      subdeckVal: selectedSubdeck,
      offsetVal: 0,
      append: false,
    });
  }

  function handleSortChange(nextSort: CardSort) {
    setSort(nextSort);
    void fetchCardsPage({
      qVal: search,
      filterVal: filter,
      sortVal: nextSort,
      subdeckVal: selectedSubdeck,
      offsetVal: 0,
      append: false,
    });
  }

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

  async function handleExport(format: "json" | "tsv" | "csv") {
    setExportOpen(false);
    setExporting(true);
    try {
      let exportCards: Flashcard[];
      if (!hasMore && !search.trim() && filter === "all" && !selectedSubdeck) {
        exportCards = cards;
      } else {
        exportCards = [];
        let cursor = 0;
        let more = true;
        const subdeckParam = selectedSubdeck
          ? `&subdeck=${encodeURIComponent(selectedSubdeck)}`
          : "";
        while (more) {
          const res = await fetch(
            `/api/decks/${deck.id}?offset=${cursor}&limit=40&sort=due${subdeckParam}`
          );
          if (!res.ok) {
            throw new Error("Failed to fetch cards for export");
          }
          const pageData = (await res.json()) as {
            cards: Flashcard[];
            nextOffset: number;
            hasMore: boolean;
          };
          exportCards.push(...pageData.cards);
          more = pageData.hasMore && pageData.nextOffset > cursor;
          cursor = pageData.nextOffset;
        }
      }

      const content =
        format === "json"
          ? exportCardsToJson(deck.name, deck.description, exportCards)
          : format === "tsv"
            ? exportCardsToAnkiTsv(exportCards)
            : exportCardsToCsv(exportCards);
      const mime =
        format === "json"
          ? "application/json"
          : format === "tsv"
            ? "text/tab-separated-values"
            : "text/csv";
      const filename = `${safeSlug}.${format}`;

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast(`Exported ${exportCards.length} cards to ${filename}`, "success");
    } catch {
      toast("Failed to export deck", "error");
    } finally {
      setExporting(false);
    }
  }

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
                {(refreshing || loadingQuery) && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {loadingQuery ? "Searching" : "Syncing"}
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
                    {deck.totalCards}
                  </strong>{" "}
                  {deck.totalCards === 1 ? "card" : "cards"}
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
                {deck.totalCards > 0 && (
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
                href={
                  selectedSubdeck
                    ? `/decks/${deck.id}/study?subdeck=${encodeURIComponent(selectedSubdeck)}`
                    : `/decks/${deck.id}/study`
                }
                className={clsx(
                  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-medium transition-colors",
                  deck.totalCards === 0
                    ? "pointer-events-none bg-surface-elevated text-ink-tertiary opacity-45"
                    : deck.dueCount > 0
                      ? "bg-accent-strong text-white shadow-xs hover:opacity-92"
                      : "border border-border bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-hover hover:text-ink"
                )}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {selectedSubdeck ? "Study Folder" : `Study Due (${deck.dueCount})`}
              </Link>

              <Link
                href={
                  selectedSubdeck
                    ? `/decks/${deck.id}/study?mode=cram&subdeck=${encodeURIComponent(selectedSubdeck)}`
                    : `/decks/${deck.id}/study?mode=cram`
                }
                className={clsx(
                  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors",
                  deck.totalCards === 0
                    ? "pointer-events-none border border-border bg-surface text-ink-tertiary opacity-45"
                    : deck.dueCount === 0
                      ? "bg-ink text-bg hover:opacity-90"
                      : "border border-border bg-surface text-ink hover:border-border-strong hover:bg-surface-hover"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                {selectedSubdeck ? "Cram Folder" : "Cram All"}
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
                  loading={exporting}
                  leftIcon={<Upload className="h-3.5 w-3.5 text-ink-secondary" />}
                  onClick={() => setExportOpen((v) => !v)}
                >
                  {exporting ? "Exporting..." : "Export"}
                </Button>
                {exportOpen && (
                  <div className="animate-page-enter absolute right-0 z-20 mt-1.5 w-48 rounded-lg border border-border-strong bg-surface-elevated p-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => void handleExport("json")}
                      className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                    >
                      JSON (.json)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("tsv")}
                      className="block w-full rounded-md px-3 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                    >
                      Anki Plain Text (.tsv)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("csv")}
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

        {/* Sub-deck Folder Hierarchy */}
        {deck.folders && deck.folders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setFoldersOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-2 text-left text-xs font-medium text-ink transition-colors hover:text-accent"
              >
                {foldersOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-ink-tertiary" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-ink-tertiary" />
                )}
                <FolderOpen className="h-3.5 w-3.5 text-accent" />
                <span className="font-mono text-[11px] uppercase tracking-wider">
                  Folders ({deck.folders.length})
                </span>
              </button>

              {selectedSubdeck && (
                <button
                  type="button"
                  onClick={() => handleSelectSubdeck(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                >
                  <X className="h-3 w-3" />
                  Clear folder filter
                </button>
              )}
            </div>

            {foldersOpen && (
              <FolderTree
                deckId={deck.id}
                folders={deck.folders}
                mode="detail"
                activeSubdeck={selectedSubdeck}
                onSelectSubdeck={handleSelectSubdeck}
              />
            )}
          </section>
        )}

        {/* Active Folder Banner */}
        {selectedSubdeck && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/35 bg-accent/8 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs text-ink">
              <Folder className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                Folder:
              </span>
              <span className="truncate font-medium">
                {selectedSubdeck.replace(/::/g, " / ")}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-ink-secondary tabular-nums">
                ({totalMatching} cards)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/decks/${deck.id}/study?subdeck=${encodeURIComponent(selectedSubdeck)}`}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-strong px-2.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
              >
                <BookOpen className="h-3 w-3" />
                Study Folder
              </Link>
              <Link
                href={`/decks/${deck.id}/study?mode=cram&subdeck=${encodeURIComponent(selectedSubdeck)}`}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-[11px] font-medium text-ink transition-colors hover:border-border-strong"
              >
                <Layers className="h-3 w-3" />
                Cram
              </Link>
              <button
                type="button"
                onClick={() => handleSelectSubdeck(null)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-bg px-2 text-[11px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
              >
                All cards
              </button>
            </div>
          </div>
        )}

        {/* Inline Quick-Add */}
        <QuickAddBar
          deckId={deck.id}
          expanded={quickAddExpanded}
          onExpandedChange={setQuickAddExpanded}
          onCardAdded={(card) => {
            if (showDetailedCards) {
              setCards((prev) => [card, ...prev]);
            }
            setTotalMatching((prev) => prev + 1);
            toast("Card added", "success");
            void refreshDeck();
          }}
        />

        {/* Cards Section */}
        {deck.totalCards === 0 ? (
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
        ) : !showDetailedCards ? (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3.5 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <div className="text-xs font-medium text-ink">
                {totalMatching.toLocaleString()} card
                {totalMatching === 1 ? "" : "s"}
                {selectedSubdeck
                  ? ` in ${selectedSubdeck.replace(/::/g, " / ")}`
                  : " in this deck"}
              </div>
              <p className="text-[11px] text-ink-secondary">
                Detailed front &amp; back previews stay hidden until opened to keep browsing instant.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={handleShowDetailedCards}
            >
              Show detailed front &amp; back
            </Button>
          </div>
        ) : (
          <>
            {/* Search, Filters & Sort */}
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Search front, back, or #tag..."
                    className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-8 text-xs text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent"
                  />
                </div>

                <div className="inline-flex w-fit rounded-lg border border-border bg-surface p-0.5">
                  {(
                    [
                      { id: "all", label: "All", count: deck.totalCards },
                      { id: "due", label: "Due", count: deck.dueCount },
                      { id: "new", label: "New", count: deck.newCount },
                      {
                        id: "mastered",
                        label: "Mastered",
                        count: deck.masteredCount,
                      },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => handleFilterChange(pill.id)}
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

              <div className="flex flex-wrap items-center gap-2.5">
                {totalMatching > 0 && (
                  <span className="font-mono text-[11px] text-ink-tertiary tabular-nums">
                    Showing {cards.length} of {totalMatching}
                  </span>
                )}
                <Select
                  value={sort}
                  onChange={(e) => handleSortChange(e.target.value as CardSort)}
                  className="h-9"
                  aria-label="Sort cards"
                >
                  <option value="due">Sort: Due soonest</option>
                  <option value="newest">Sort: Newest first</option>
                  <option value="oldest">Sort: Oldest first</option>
                </Select>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<EyeOff className="h-3.5 w-3.5" />}
                  onClick={handleHideDetailedCards}
                >
                  Hide front &amp; back
                </Button>
              </div>
            </div>

            {/* Card List */}
            {loadingQuery && cards.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-12 text-xs text-ink-secondary">
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span>Loading card previews...</span>
              </div>
            ) : cards.length === 0 ? (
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
                      setSelectedSubdeck(null);
                      if (typeof window !== "undefined") {
                        window.history.replaceState(null, "", `/decks/${deck.id}`);
                      }
                      void fetchCardsPage({
                        qVal: "",
                        filterVal: "all",
                        sortVal: sort,
                        subdeckVal: null,
                        includeCardsVal: true,
                        offsetVal: 0,
                        append: false,
                      });
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
          <div className="space-y-4">
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {cards.map((card) => {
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
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Badge variant={badgeVariant}>{badge.label}</Badge>
                        {card.subdeck && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectSubdeck(card.subdeck ?? null)
                            }
                            className="inline-flex max-w-[190px] cursor-pointer items-center gap-1 truncate rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary transition-colors hover:border-accent/40 hover:text-accent"
                            title={card.subdeck.replace(/::/g, " / ")}
                          >
                            <Folder className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">
                              {card.subdeck.replace(/::/g, " / ")}
                            </span>
                          </button>
                        )}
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

            {hasMore && (
              <div className="flex items-center justify-center pt-1">
                <Button
                  variant="secondary"
                  size="md"
                  loading={loadingMore}
                  onClick={() =>
                    void fetchCardsPage({
                      qVal: search,
                      filterVal: filter,
                      sortVal: sort,
                      subdeckVal: selectedSubdeck,
                      includeCardsVal: true,
                      offsetVal: nextOffset,
                      append: true,
                    })
                  }
                >
                  {loadingMore
                    ? "Loading more cards..."
                    : `Load more cards (${Math.max(0, totalMatching - cards.length)} remaining)`}
                </Button>
              </div>
            )}
          </div>
            )}
          </>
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

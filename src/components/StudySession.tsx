"use client";

import { clsx } from "clsx";
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Layers,
  Loader2,
  Moon,
  Pencil,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CardEditModal } from "@/components/CardEditModal";
import type { CardTextSize } from "@/components/CardRenderer";
import { FlipCard } from "@/components/FlipCard";
import { usePreferences } from "@/components/PreferencesProvider";
import { Badge } from "@/components/ui/Badge";
import { Dialog } from "@/components/ui/Dialog";
import { Tooltip } from "@/components/ui/Tooltip";
import { ACCENT_META } from "@/lib/accents";
import { getCardStateLabel, previewIntervals } from "@/lib/fsrs";
import { emitNavStart } from "@/lib/nav-events";
import { shuffleArray } from "@/lib/shuffle";
import type {
  DeckAccent,
  DeckSummary,
  Flashcard,
  ReviewRating,
} from "@/lib/types";

interface StudySessionProps {
  deck?: DeckSummary;
  decks?: DeckSummary[];
  initialQueue: Flashcard[];
  initialRemainingIds?: string[];
  allCardsCount: number;
  mode: "study" | "cram";
  subdeck?: string;
  backHref?: string;
  isShuffled?: boolean;
}

const emptySubscribe = () => () => {};

const NEXT_SIZE: Record<CardTextSize, CardTextSize> = {
  md: "lg",
  lg: "sm",
  sm: "md",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function StudySession({
  deck,
  decks,
  initialQueue,
  initialRemainingIds = [],
  allCardsCount,
  mode,
  subdeck,
  backHref: backHrefProp,
  isShuffled = false,
}: StudySessionProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { preferences, updatePreferences } = usePreferences();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const activeDecks = useMemo(
    () => decks ?? (deck ? [deck] : []),
    [deck, decks]
  );
  const isMultiDeck = activeDecks.length > 1;
  const backHref =
    backHrefProp ??
    (activeDecks.length === 1 ? `/decks/${activeDecks[0].id}` : "/");

  const headerTitle = useMemo(() => {
    if (activeDecks.length === 0) return "Study";
    if (activeDecks.length === 1) return activeDecks[0].name;
    if (activeDecks.length === 2) {
      return `${activeDecks[0].name} + ${activeDecks[1].name}`;
    }
    return `${activeDecks.length} Decks Mixed`;
  }, [activeDecks]);

  const deckMap = useMemo(() => {
    const map: Record<string, { name: string; accent: DeckAccent }> = {};
    for (const d of activeDecks) {
      map[d.id] = { name: d.name, accent: d.accent };
    }
    return map;
  }, [activeDecks]);

  const [queue, setQueue] = useState<Flashcard[]>(initialQueue);
  const [remainingIds, setRemainingIds] =
    useState<string[]>(initialRemainingIds);
  const [loadingMoreBatch, setLoadingMoreBatch] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [passedCount, setPassedCount] = useState(0);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [syncingCount, setSyncingCount] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sessionStartMs, setSessionStartMs] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [shuffledBadge, setShuffledBadge] = useState(isShuffled);
  const cardShownAtRef = useRef<number>(0);
  const remainingIdsRef = useRef<string[]>(initialRemainingIds);
  const fetchingBatchRef = useRef(false);

  const loadNextBatch = useCallback(async (idsSource?: string[]) => {
    const source = idsSource ?? remainingIdsRef.current;
    if (fetchingBatchRef.current || source.length === 0) return;

    fetchingBatchRef.current = true;
    setLoadingMoreBatch(true);
    const batchIds = source.slice(0, 25);
    const tailIds = source.slice(25);

    try {
      const res = await fetch("/api/study/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardIds: batchIds }),
      });
      if (!res.ok) {
        setSyncError("Could not load next cards batch.");
        return;
      }
      const data = (await res.json()) as {
        cards: Flashcard[];
        overflowIds?: string[];
      };

      const nextRemaining = [...(data.overflowIds ?? []), ...tailIds];
      remainingIdsRef.current = nextRemaining;
      setRemainingIds(nextRemaining);

      if (data.cards.length > 0) {
        setQueue((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const merged = [...prev];
          for (const item of data.cards) {
            if (!seen.has(item.id)) merged.push(item);
          }
          return merged;
        });
      }
      setSyncError(null);
    } catch {
      setSyncError("Offline or network error while loading next cards.");
    } finally {
      fetchingBatchRef.current = false;
      setLoadingMoreBatch(false);
    }
  }, []);

  useEffect(() => {
    if (cardShownAtRef.current === 0) {
      cardShownAtRef.current = Date.now();
    }
    if (initialQueue.length <= 8 && initialRemainingIds.length > 0) {
      const timer = window.setTimeout(() => {
        void loadNextBatch();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [initialQueue.length, initialRemainingIds.length, loadNextBatch]);

  const currentCard = queue[0] ?? null;

  const intervals = useMemo(() => {
    if (!currentCard) return null;
    return previewIntervals(currentCard, new Date());
  }, [currentCard]);

  const currentCardStateLabel = useMemo(() => {
    if (!currentCard) return undefined;
    return getCardStateLabel(currentCard).label;
  }, [currentCard]);

  const totalRemainingCount = queue.length + remainingIds.length;
  const totalSessionEstimate = reviewedCount + totalRemainingCount;
  const progressPct =
    totalSessionEstimate > 0
      ? Math.min(100, Math.round((reviewedCount / totalSessionEstimate) * 100))
      : 100;

  function handleCycleTextSize() {
    const next = NEXT_SIZE[preferences.textSize];
    updatePreferences({ textSize: next });
  }

  const syncReview = useCallback(
    async (cardId: string, rating: ReviewRating, durationMs: number) => {
      setSyncingCount((c) => c + 1);
      try {
        const res = await fetch(`/api/cards/${cardId}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating, durationMs }),
        });
        if (!res.ok) {
          setSyncError("Could not sync last review to database.");
        } else {
          setSyncError(null);
        }
      } catch {
        setSyncError("Offline or network error while syncing review.");
      } finally {
        setSyncingCount((c) => Math.max(0, c - 1));
      }
    },
    []
  );

  const handleShuffleRemaining = useCallback(() => {
    setQueue((prev) => shuffleArray(prev));
    const shuffledTail = shuffleArray(remainingIdsRef.current);
    remainingIdsRef.current = shuffledTail;
    setRemainingIds(shuffledTail);
    setFlipped(false);
    setShuffledBadge(true);
    cardShownAtRef.current = Date.now();
  }, []);

  const handleRestartShuffled = useCallback(() => {
    const now = Date.now();
    const shuffledTail = shuffleArray(initialRemainingIds);
    remainingIdsRef.current = shuffledTail;
    setRemainingIds(shuffledTail);
    setQueue(shuffleArray(initialQueue));
    setFlipped(false);
    setReviewedCount(0);
    setPassedCount(0);
    setElapsedSec(0);
    setSessionStartMs(now);
    setShuffledBadge(true);
    cardShownAtRef.current = now;
  }, [initialQueue, initialRemainingIds]);

  const handleRate = useCallback(
    (rating: ReviewRating) => {
      if (!currentCard || !flipped) return;
      const now = Date.now();
      const durationMs = cardShownAtRef.current
        ? Math.max(0, now - cardShownAtRef.current)
        : 0;

      setReviewedCount((c) => c + 1);
      if (rating >= 2) {
        setPassedCount((c) => c + 1);
      }

      const willFinish =
        queue.length === 1 &&
        rating !== 1 &&
        remainingIdsRef.current.length === 0;
      if (willFinish) {
        setElapsedSec(Math.max(1, Math.round((now - sessionStartMs) / 1000)));
      }

      const nextLen = rating === 1 ? queue.length : queue.length - 1;
      setQueue((prev) => {
        const [head, ...rest] = prev;
        if (!head) return [];
        if (rating === 1) {
          const insertAt = Math.min(rest.length, 3);
          const nextQueue = [...rest];
          nextQueue.splice(insertAt, 0, head);
          return nextQueue;
        }
        return rest;
      });

      setFlipped(false);
      cardShownAtRef.current = now;

      if (nextLen <= 8 && remainingIdsRef.current.length > 0) {
        void loadNextBatch();
      }

      if (mode === "study") {
        void syncReview(currentCard.id, rating, durationMs);
      }
    },
    [
      currentCard,
      flipped,
      loadNextBatch,
      mode,
      queue.length,
      sessionStartMs,
      syncReview,
    ]
  );

  const handleCramNext = useCallback(() => {
    if (!currentCard) return;
    const now = Date.now();
    setReviewedCount((c) => c + 1);
    setPassedCount((c) => c + 1);
    if (queue.length === 1 && remainingIdsRef.current.length === 0) {
      setElapsedSec(Math.max(1, Math.round((now - sessionStartMs) / 1000)));
    }
    const nextLen = queue.length - 1;
    setQueue((prev) => prev.slice(1));
    setFlipped(false);
    cardShownAtRef.current = now;

    if (nextLen <= 8 && remainingIdsRef.current.length > 0) {
      void loadNextBatch();
    }
  }, [currentCard, loadNextBatch, queue.length, sessionStartMs]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (editingCard || shortcutsOpen || isEditableElement(e.target)) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        emitNavStart();
        router.push(backHref);
        return;
      }

      if (!currentCard) return;

      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((v) => !v);
        return;
      }

      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        setEditingCard(currentCard);
        return;
      }

      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleShuffleRemaining();
        return;
      }

      if (!flipped) return;

      if (mode === "cram" && (e.key === "Enter" || e.key === "ArrowRight")) {
        e.preventDefault();
        handleCramNext();
        return;
      }

      if (e.key === "1") {
        e.preventDefault();
        handleRate(1);
      } else if (e.key === "2") {
        e.preventDefault();
        handleRate(2);
      } else if (e.key === "3") {
        e.preventDefault();
        handleRate(3);
      } else if (e.key === "4") {
        e.preventDefault();
        handleRate(4);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    backHref,
    currentCard,
    editingCard,
    flipped,
    handleCramNext,
    handleRate,
    handleShuffleRemaining,
    mode,
    router,
    shortcutsOpen,
  ]);

  const accuracyPct =
    reviewedCount > 0 ? Math.round((passedCount / reviewedCount) * 100) : 100;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      {/* Ultra-thin Top Session Progress Bar */}
      <div className="h-[3px] w-full bg-surface-elevated">
        <div
          className="h-full bg-accent transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Focused Top Bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link
            href={backHref}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{headerTitle}</span>
            {preferences.showShortcutHints && (
              <kbd className="hidden rounded border border-border bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-tertiary sm:inline">
                Esc
              </kbd>
            )}
          </Link>

          <Badge
            variant={mode === "cram" ? "warning" : "accent"}
            className="hidden md:inline-flex"
          >
            {mode === "cram"
              ? shuffledBadge
                ? "Mixed Cram"
                : "Cram"
              : shuffledBadge
                ? "Mixed FSRS"
                : "FSRS"}
          </Badge>

          {subdeck && (
            <span
              className="hidden max-w-[220px] truncate rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary sm:inline-block"
              title={subdeck.replace(/::/g, " / ")}
            >
              {subdeck.replace(/::/g, " / ")}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {syncingCount > 0 && (
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-surface px-2 py-1 font-mono text-[10px] text-accent"
              title="Saving review"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span className="hidden sm:inline">Syncing</span>
            </span>
          )}

          {currentCard && (
            <span className="whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary tabular-nums">
              {reviewedCount + 1} / {totalSessionEstimate}
              <span className="hidden text-ink-tertiary sm:inline">
                {" "}
                · {totalRemainingCount} left
              </span>
            </span>
          )}

          {currentCard && (
            <Tooltip content="Cycle card text size">
              <button
                type="button"
                onClick={handleCycleTextSize}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface font-mono text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink sm:w-auto sm:px-2.5"
                aria-label="Cycle card text size"
              >
                <span>A</span>
                <span className="ml-0.5 hidden text-[10px] uppercase text-ink-tertiary sm:inline">
                  {preferences.textSize}
                </span>
              </button>
            </Tooltip>
          )}

          {currentCard && totalRemainingCount > 1 && (
            <Tooltip content="Shuffle remaining cards" shortcut="S">
              <button
                type="button"
                onClick={handleShuffleRemaining}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                aria-label="Shuffle remaining cards"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}

          {currentCard && (
            <Tooltip content="Edit card" shortcut="E">
              <button
                type="button"
                onClick={() => setEditingCard(currentCard)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                aria-label="Edit card"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          )}

          <Tooltip content="Keyboard shortcuts" shortcut="?">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:border-border-strong hover:text-ink sm:inline-flex"
              aria-label="Keyboard shortcuts"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Tooltip content="Switch theme">
            <button
              type="button"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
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
          </Tooltip>
        </div>
      </header>

      {syncError && (
        <div className="mx-auto mb-2 max-w-md rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-center text-xs text-amber-500 dark:text-amber-300">
          {syncError}
        </div>
      )}

      {/* Center Stage */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-3 py-2 sm:px-6 sm:py-4">
        {currentCard ? (
          <div key={currentCard.id} className="animate-card-enter w-full">
            <FlipCard
              front={currentCard.front}
              back={currentCard.back}
              tags={currentCard.tags}
              flipped={flipped}
              textSize={preferences.textSize}
              showQuestionRecap={preferences.showQuestionRecap}
              showShortcutHints={preferences.showShortcutHints}
              reduceFlipMotion={preferences.reduceFlipMotion}
              cardStateLabel={currentCardStateLabel}
              sourceDeck={isMultiDeck ? deckMap[currentCard.deckId] : undefined}
              onFlip={() => setFlipped((v) => !v)}
            />
          </div>
        ) : remainingIds.length > 0 || loadingMoreBatch ? (
          <div className="card-surface-highlight flex w-full max-w-md flex-col items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-accent" />
            <h2 className="font-serif text-2xl tracking-tight text-ink">
              Loading next cards...
            </h2>
            <p className="mt-1.5 text-xs text-ink-secondary">
              {remainingIds.length} card{remainingIds.length === 1 ? "" : "s"}{" "}
              remaining in this session.
            </p>
          </div>
        ) : (
          <div className="card-surface-highlight w-full max-w-lg rounded-2xl border border-border bg-surface p-7 text-center sm:p-10">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-500 dark:text-emerald-400">
              {reviewedCount > 0 ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <Sparkles className="h-6 w-6" />
              )}
            </div>

            <h1 className="font-serif text-3xl tracking-tight sm:text-4xl">
              {reviewedCount > 0
                ? "Session complete"
                : "Nothing due right now"}
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {reviewedCount > 0
                ? `You reviewed ${reviewedCount} card${reviewedCount === 1 ? "" : "s"} in ${elapsedSec}s with ${accuracyPct}% recall.`
                : `All ${allCardsCount} card${allCardsCount === 1 ? "" : "s"} in ${isMultiDeck ? "these decks" : "this deck"} are scheduled ahead.`}
            </p>

            {isMultiDeck && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {activeDecks.map((d) => {
                  const accent = ACCENT_META[d.accent];
                  return (
                    <span
                      key={d.id}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-bg px-2.5 py-1 text-xs text-ink-secondary"
                    >
                      <span
                        className={clsx("h-1.5 w-1.5 rounded-full", accent.dot)}
                      />
                      {d.name}
                    </span>
                  );
                })}
              </div>
            )}

            {reviewedCount > 0 && (
              <div className="mt-6 grid grid-cols-3 gap-2 rounded-xl border border-border bg-bg p-3.5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                    Reviewed
                  </div>
                  <div className="mt-0.5 font-serif text-2xl tabular-nums">
                    {reviewedCount}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                    Retention
                  </div>
                  <div className="mt-0.5 font-serif text-2xl tabular-nums">
                    {accuracyPct}%
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                    Time
                  </div>
                  <div className="mt-0.5 font-serif text-2xl tabular-nums">
                    {elapsedSec}s
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Link
                href={backHref}
                className="rounded-lg bg-ink px-4 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90"
              >
                {isMultiDeck ? "Back to Library" : "Back to Deck"}
              </Link>

              {initialQueue.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestartShuffled}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-border-strong"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Shuffle &amp; Study Again
                </button>
              )}

              {!isMultiDeck && allCardsCount > 0 && activeDecks[0] && (
                <Link
                  href={
                    subdeck
                      ? `/decks/${activeDecks[0].id}/study?mode=cram&subdeck=${encodeURIComponent(subdeck)}`
                      : `/decks/${activeDecks[0].id}/study?mode=cram`
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-border-strong"
                >
                  <Layers className="h-3.5 w-3.5" />
                  {subdeck ? "Cram This Folder" : "Cram All Cards"}
                </Link>
              )}

              {!isMultiDeck && (
                <Link
                  href="/"
                  className="rounded-lg border border-border px-4 py-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  All Decks
                </Link>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Thumb-Friendly Bottom Review Dock */}
      {currentCard && (
        <footer className="sticky bottom-0 border-t border-border bg-bg/92 px-3 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6">
          <div className="mx-auto max-w-[740px]">
            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 text-sm font-medium text-bg shadow-lg transition-opacity hover:opacity-92"
              >
                <span>Show Answer</span>
                {preferences.showShortcutHints && (
                  <kbd className="hidden rounded border border-bg/25 bg-bg/15 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                    Space
                  </kbd>
                )}
              </button>
            ) : mode === "cram" ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setQueue((prev) => {
                      const [head, ...rest] = prev;
                      return head ? [...rest, head] : [];
                    });
                    setFlipped(false);
                  }}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-border bg-surface py-3 text-xs font-medium text-ink transition-colors hover:bg-surface-hover sm:text-sm"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Practice Again
                </button>
                <button
                  type="button"
                  onClick={handleCramNext}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-accent-strong py-3 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-92 sm:text-sm"
                >
                  <span>Got It · Next</span>
                  {preferences.showShortcutHints && (
                    <kbd className="hidden rounded border border-white/25 bg-white/15 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                      ↵
                    </kbd>
                  )}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                {(
                  [
                    {
                      rating: 1 as ReviewRating,
                      label: "Again",
                      interval: intervals?.again ?? "1m",
                      tone: "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/18",
                    },
                    {
                      rating: 2 as ReviewRating,
                      label: "Hard",
                      interval: intervals?.hard ?? "10m",
                      tone: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 hover:bg-amber-500/18",
                    },
                    {
                      rating: 3 as ReviewRating,
                      label: "Good",
                      interval: intervals?.good ?? "1d",
                      tone: "border-accent/55 bg-accent/18 text-ink ring-1 ring-accent/25 hover:bg-accent/25",
                    },
                    {
                      rating: 4 as ReviewRating,
                      label: "Easy",
                      interval: intervals?.easy ?? "4d",
                      tone: "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/18",
                    },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.rating}
                    type="button"
                    onClick={() => handleRate(btn.rating)}
                    className={clsx(
                      "flex min-h-[56px] flex-col items-center justify-center rounded-xl border px-1.5 py-2 transition-colors sm:min-h-[58px] sm:px-2",
                      btn.tone
                    )}
                  >
                    <span className="whitespace-nowrap text-xs font-semibold sm:text-sm">
                      {btn.label}
                    </span>
                    {(preferences.showIntervals ||
                      preferences.showShortcutHints) && (
                      <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap font-mono text-[10px] opacity-85 tabular-nums">
                        {preferences.showIntervals && (
                          <span>{btn.interval}</span>
                        )}
                        {preferences.showShortcutHints && (
                          <span className="hidden opacity-65 sm:inline">
                            {preferences.showIntervals ? `· ${btn.rating}` : btn.rating}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </footer>
      )}

      <CardEditModal
        card={editingCard}
        onClose={() => setEditingCard(null)}
        onSaved={(updated) => {
          setQueue((prev) =>
            prev.map((c) => (c.id === updated.id ? updated : c))
          );
        }}
      />

      <Dialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        size="sm"
        title="Study Shortcuts"
        description="Keyboard-first controls for rapid active recall."
      >
        <div className="divide-y divide-border text-xs">
          {[
            { key: "Space", desc: "Flip card (Front / Answer)" },
            { key: "1 / 2 / 3 / 4", desc: "Rate Again, Hard, Good, Easy" },
            { key: "Enter / →", desc: "Next card in Cram mode" },
            { key: "E", desc: "Quick-edit current card" },
            { key: "S", desc: "Shuffle remaining cards" },
            { key: "?", desc: "Open shortcuts guide" },
            { key: "Esc", desc: "Exit study session" },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-4 py-2.5"
            >
              <span className="text-ink-secondary">{row.desc}</span>
              <kbd className="rounded border border-border bg-surface-elevated px-2 py-0.5 font-mono text-[11px] text-ink">
                {row.key}
              </kbd>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}

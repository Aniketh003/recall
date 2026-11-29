"use client";

import { Check, Loader2, Shuffle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ACCENT_META } from "@/lib/accents";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";
import { clsx } from "clsx";

interface MixDecksModalProps {
  open: boolean;
  decks: DeckSummary[];
  onClose: () => void;
}

export function MixDecksModal(props: MixDecksModalProps) {
  if (!props.open) return null;
  return <MixDecksModalInner decks={props.decks} onClose={props.onClose} />;
}

function MixDecksModalInner({
  decks,
  onClose,
}: Omit<MixDecksModalProps, "open">) {
  const router = useRouter();
  const nonEmptyDecks = useMemo(
    () => decks.filter((d) => d.totalCards > 0),
    [decks]
  );

  // Pre-select the first 2 non-empty decks so summarizing 2 decks takes 1 click
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    nonEmptyDecks.slice(0, 2).map((d) => d.id)
  );
  const [mode, setMode] = useState<"cram" | "study">("cram");
  const [shuffle, setShuffle] = useState(true);
  const [limit, setLimit] = useState<string>("all");
  const [starting, setStarting] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const readyStats = useMemo(() => {
    let totalCards = 0;
    let dueCards = 0;
    for (const d of decks) {
      if (!selectedSet.has(d.id)) continue;
      totalCards += d.totalCards;
      dueCards += d.dueCount;
    }
    const rawAvailable = mode === "cram" ? totalCards : dueCards;
    const numericLimit = limit === "all" ? null : Number(limit);
    const effective =
      numericLimit && numericLimit > 0
        ? Math.min(rawAvailable, numericLimit)
        : rawAvailable;
    return { totalCards, dueCards, rawAvailable, effective };
  }, [decks, selectedSet, mode, limit]);

  function toggleDeck(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleStart() {
    if (selectedIds.length === 0 || readyStats.effective === 0) return;
    setStarting(true);
    const params = new URLSearchParams({
      decks: selectedIds.join(","),
      mode,
      shuffle: shuffle ? "1" : "0",
    });
    if (limit !== "all") {
      params.set("limit", limit);
    }
    emitNavStart();
    onClose();
    router.push(`/study?${params.toString()}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Shuffle className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif text-2xl tracking-tight">
                Mix &amp; Shuffle Decks
              </h2>
              <p className="text-xs text-ink-secondary">
                Select two or more decks to interleave and summarize together.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label="Close mix decks modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          data-lenis-prevent
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {/* Deck Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Select Decks ({selectedIds.length} chosen)
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(nonEmptyDecks.map((d) => d.id))
                  }
                  className="text-accent hover:underline"
                >
                  Select all
                </button>
                <span className="text-ink-tertiary">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-ink-secondary hover:text-ink"
                >
                  Clear
                </button>
              </div>
            </div>

            {decks.length === 0 ? (
              <p className="rounded-xl border border-border bg-bg p-4 text-center text-xs text-ink-secondary">
                Create or import at least one deck first.
              </p>
            ) : (
              <div className="max-h-56 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg/50">
                {decks.map((deck) => {
                  const accent = ACCENT_META[deck.accent];
                  const disabled = deck.totalCards === 0;
                  const checked = selectedSet.has(deck.id);
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggleDeck(deck.id)}
                      className={clsx(
                        "flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors",
                        disabled
                          ? "cursor-not-allowed opacity-45"
                          : "hover:bg-surface-hover"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={clsx(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                            checked
                              ? "border-accent bg-accent text-white"
                              : "border-border-strong bg-surface"
                          )}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span
                          className={clsx(
                            "h-2 w-2 shrink-0 rounded-full",
                            accent.dot
                          )}
                        />
                        <span className="truncate text-sm font-medium text-ink">
                          {deck.name}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-ink-tertiary tabular-nums">
                        <span className="whitespace-nowrap">
                          {deck.totalCards} cards
                        </span>
                        {deck.dueCount > 0 && (
                          <span className="whitespace-nowrap rounded-full bg-accent/12 px-2 py-0.5 text-accent">
                            {deck.dueCount} due
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mode */}
          <div>
            <span className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
              Session Mode
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("cram")}
                className={clsx(
                  "rounded-xl border p-3 text-left transition-colors",
                  mode === "cram"
                    ? "border-accent bg-accent/10"
                    : "border-border bg-bg hover:border-border-strong"
                )}
              >
                <div className="text-xs font-semibold text-ink">
                  Cram &amp; Summarize
                </div>
                <div className="mt-0.5 text-[11px] text-ink-secondary">
                  All cards across selected decks without altering FSRS dates
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode("study")}
                className={clsx(
                  "rounded-xl border p-3 text-left transition-colors",
                  mode === "study"
                    ? "border-accent bg-accent/10"
                    : "border-border bg-bg hover:border-border-strong"
                )}
              >
                <div className="text-xs font-semibold text-ink">
                  Due Review (FSRS)
                </div>
                <div className="mt-0.5 text-[11px] text-ink-secondary">
                  Mixes due &amp; new cards and updates FSRS schedules
                </div>
              </button>
            </div>
          </div>

          {/* Shuffle + Card Limit */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
              <span className="font-medium text-ink">Shuffle cards across decks</span>
              <input
                type="checkbox"
                checked={shuffle}
                onChange={(e) => setShuffle(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-indigo-500"
              />
            </label>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3.5 py-2">
              <span className="text-xs font-medium text-ink">Card limit</span>
              <select
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs text-ink outline-hidden focus:border-accent"
                aria-label="Card limit"
              >
                <option value="all">All ({readyStats.rawAvailable})</option>
                <option value="20">20 cards</option>
                <option value="40">40 cards</option>
                <option value="60">60 cards</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="text-center font-mono text-xs text-ink-secondary sm:text-left">
            {selectedIds.length} deck{selectedIds.length === 1 ? "" : "s"} ·{" "}
            <strong className="text-ink">{readyStats.effective}</strong> card
            {readyStats.effective === 1 ? "" : "s"} ready
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover sm:py-2"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                starting || selectedIds.length === 0 || readyStats.effective === 0
              }
              onClick={handleStart}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 sm:flex-none sm:py-2"
            >
              {starting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Shuffle className="h-3.5 w-3.5" />
              )}
              {starting ? "Starting..." : "Start Mixed Session"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

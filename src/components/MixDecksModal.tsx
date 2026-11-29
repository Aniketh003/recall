"use client";

import { clsx } from "clsx";
import { Check, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Input";
import { ACCENT_META } from "@/lib/accents";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";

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
    <Dialog
      open
      onClose={onClose}
      size="lg"
      icon={<Shuffle className="h-4 w-4" />}
      title="Mix & Shuffle Decks"
      description="Interleave two or more decks into a unified study or cram session."
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-center font-mono text-xs text-ink-secondary tabular-nums sm:text-left">
            {selectedIds.length} deck{selectedIds.length === 1 ? "" : "s"} ·{" "}
            <strong className="text-ink">{readyStats.effective}</strong> card
            {readyStats.effective === 1 ? "" : "s"} ready
          </span>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="accent"
              size="sm"
              loading={starting}
              disabled={selectedIds.length === 0 || readyStats.effective === 0}
              leftIcon={<Shuffle className="h-3.5 w-3.5" />}
              onClick={handleStart}
              className="flex-1 sm:flex-none"
            >
              {starting ? "Starting..." : "Start Mixed Session"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
              Select Decks ({selectedIds.length} chosen)
            </span>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(nonEmptyDecks.map((d) => d.id))}
                className="font-medium text-accent hover:underline"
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs">
            <span className="font-medium text-ink">
              Shuffle cards across decks
            </span>
            <input
              type="checkbox"
              checked={shuffle}
              onChange={(e) => setShuffle(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-indigo-500"
            />
          </label>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3.5 py-2">
            <span className="text-xs font-medium text-ink">Card limit</span>
            <Select
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="py-1"
              aria-label="Card limit"
            >
              <option value="all">All ({readyStats.rawAvailable})</option>
              <option value="20">20 cards</option>
              <option value="40">40 cards</option>
              <option value="60">60 cards</option>
            </Select>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

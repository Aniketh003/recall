"use client";

import { Loader2, X } from "lucide-react";
import { useState } from "react";
import { ACCENT_LIST, ACCENT_META } from "@/lib/accents";
import type { DeckAccent, DeckSummary } from "@/lib/types";
import { clsx } from "clsx";

interface DeckModalProps {
  open: boolean;
  initialDeck?: DeckSummary | null;
  onClose: () => void;
  onSaved: (deck: DeckSummary) => void;
}

export function DeckModal(props: DeckModalProps) {
  if (!props.open) return null;
  return (
    <DeckModalInner
      key={props.initialDeck?.id ?? "new"}
      initialDeck={props.initialDeck}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}

function DeckModalInner({
  initialDeck,
  onClose,
  onSaved,
}: Omit<DeckModalProps, "open">) {
  const [name, setName] = useState(initialDeck?.name ?? "");
  const [description, setDescription] = useState(
    initialDeck?.description ?? ""
  );
  const [accent, setAccent] = useState<DeckAccent>(
    initialDeck?.accent ?? "indigo"
  );
  const [dailyNewLimit, setDailyNewLimit] = useState(
    initialDeck?.dailyNewLimit ?? 20
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a deck name.");
      return;
    }
    setSaving(true);
    setError(null);

    try {
      const endpoint = initialDeck
        ? `/api/decks/${initialDeck.id}`
        : "/api/decks";
      const method = initialDeck ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          accent,
          dailyNewLimit,
        }),
      });

      const data = (await res.json()) as {
        deck?: DeckSummary;
        error?: string;
      };
      if (!res.ok || !data.deck) {
        setError(data.error ?? "Failed to save deck.");
        return;
      }

      const mergedDeck: DeckSummary = initialDeck
        ? {
            ...initialDeck,
            ...data.deck,
          }
        : data.deck;

      onSaved(mergedDeck);
      onClose();
    } catch {
      setError("Network error while saving deck.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-border bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-4">
          <h2 className="font-serif text-2xl tracking-tight">
            {initialDeck ? "Edit Deck" : "New Deck"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
              Deck Name
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. System Design, Japanese Core 2k"
              className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-ink outline-hidden transition-colors focus:border-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional short note on what this deck covers"
              className="w-full resize-none rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-ink outline-hidden transition-colors focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Accent
              </label>
              <div className="flex items-center gap-2">
                {ACCENT_LIST.map((key) => {
                  const meta = ACCENT_META[key];
                  const selected = accent === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAccent(key)}
                      title={meta.label}
                      className={clsx(
                        "flex h-7 w-7 items-center justify-center rounded-full border transition-transform",
                        selected
                          ? "scale-110 border-ink ring-2 ring-offset-2 ring-offset-surface " +
                              meta.ring
                          : "border-border hover:scale-105"
                      )}
                    >
                      <span
                        className={clsx("h-3.5 w-3.5 rounded-full", meta.dot)}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                New Cards / Day
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={dailyNewLimit}
                onChange={(e) =>
                  setDailyNewLimit(
                    Math.min(500, Math.max(1, Number(e.target.value) || 20))
                  )
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-ink outline-hidden transition-colors focus:border-accent"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving
                ? "Saving..."
                : initialDeck
                  ? "Save Changes"
                  : "Create Deck"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

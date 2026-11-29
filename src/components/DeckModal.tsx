"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
import { ACCENT_LIST, ACCENT_META } from "@/lib/accents";
import type { DeckAccent, DeckSummary } from "@/lib/types";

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
        ? { ...initialDeck, ...data.deck }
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
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={initialDeck ? "Edit Deck" : "New Deck"}
      description={
        initialDeck
          ? "Update deck title, accent color, and daily new-card allowance."
          : "Organize cards into a dedicated subject deck."
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="deck-modal-form"
            variant="accent"
            size="sm"
            loading={saving}
          >
            {saving
              ? "Saving..."
              : initialDeck
                ? "Save Changes"
                : "Create Deck"}
          </Button>
        </div>
      }
    >
      <form id="deck-modal-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Deck Name
          </label>
          <Input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. System Design, Pharmacology"
          />
        </div>

        <div>
          <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Description
          </label>
          <Textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional short note on what this deck covers"
            className="resize-none"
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
                    aria-label={meta.label}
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
            <Input
              type="number"
              min={1}
              max={500}
              value={dailyNewLimit}
              onChange={(e) =>
                setDailyNewLimit(
                  Math.min(500, Math.max(1, Number(e.target.value) || 20))
                )
              }
            />
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

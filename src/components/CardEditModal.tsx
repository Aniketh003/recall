"use client";

import { Eye, EyeOff, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import type { Flashcard } from "@/lib/types";

interface CardEditModalProps {
  card: Flashcard | null;
  onClose: () => void;
  onSaved: (updated: Flashcard) => void;
}

export function CardEditModal({ card, onClose, onSaved }: CardEditModalProps) {
  if (!card) return null;
  return (
    <CardEditModalInner
      key={card.id}
      card={card}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function CardEditModalInner({
  card,
  onClose,
  onSaved,
}: {
  card: Flashcard;
  onClose: () => void;
  onSaved: (updated: Flashcard) => void;
}) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [tagsText, setTagsText] = useState(card.tags.join(", "));
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitUpdate(resetProgress = false) {
    if (!front.trim() || !back.trim()) {
      setError("Front and Back cannot be empty.");
      return;
    }

    setSaving(true);
    setError(null);

    const tags = tagsText
      .split(/[,\s]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    try {
      const res = await fetch(`/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          front: front.trim(),
          back: back.trim(),
          tags,
          resetProgress,
        }),
      });
      const data = (await res.json()) as { card?: Flashcard; error?: string };
      if (!res.ok || !data.card) {
        setError(data.error ?? "Failed to update card.");
        return;
      }
      onSaved(data.card);
      onClose();
    } catch {
      setError("Network error while updating card.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-border bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-4">
          <h2 className="font-serif text-2xl tracking-tight">Edit Card</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-ink-secondary hover:text-ink"
            >
              {preview ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Edit Raw
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink"
              aria-label="Close edit modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {preview ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg p-4">
                <span className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                  Front
                </span>
                <CardRenderer content={front} />
              </div>
              <div className="rounded-xl border border-border bg-bg p-4">
                <span className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                  Back
                </span>
                <CardRenderer content={back} />
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Front
                </label>
                <textarea
                  rows={3}
                  autoFocus
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-ink outline-hidden focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Back
                </label>
                <textarea
                  rows={5}
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-ink outline-hidden focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Tags
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="tag1, tag2"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-xs text-ink outline-hidden focus:border-accent"
                />
              </div>
            </>
          )}

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitUpdate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs text-ink-secondary transition-colors hover:border-amber-500/40 hover:text-amber-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset FSRS Progress
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitUpdate(false)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

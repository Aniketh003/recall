"use client";

import { Eye, EyeOff, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import type { Flashcard } from "@/lib/types";

interface QuickAddBarProps {
  deckId: string;
  onCardAdded: (card: Flashcard) => void;
}

export function QuickAddBar({ deckId, onCardAdded }: QuickAddBarProps) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frontRef = useRef<HTMLTextAreaElement>(null);

  async function handleAdd() {
    if (!front.trim() || !back.trim()) {
      setError("Both Front and Back are required.");
      return;
    }

    setSaving(true);
    setError(null);
    const tags = tagsText
      .split(/[,\s]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    try {
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckId,
          front: front.trim(),
          back: back.trim(),
          tags,
        }),
      });
      const data = (await res.json()) as { card?: Flashcard; error?: string };
      if (!res.ok || !data.card) {
        setError(data.error ?? "Failed to create card.");
        return;
      }

      onCardAdded(data.card);
      setFront("");
      setBack("");
      setTagsText("");
      frontRef.current?.focus();
    } catch {
      setError("Network error while adding card.");
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void handleAdd();
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Quick Add Card
          </span>
          <span className="hidden font-mono text-[10px] text-ink-tertiary sm:inline">
            Markdown · `code` · $LaTeX$
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowPreview((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:text-ink"
        >
          {showPreview ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Hide Preview
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              Live Preview
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
            Front
          </label>
          <textarea
            ref={frontRef}
            rows={3}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Prompt or question..."
            className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-ink outline-hidden transition-colors focus:border-accent"
          />
          {showPreview && front.trim() && (
            <div className="mt-2 rounded-xl border border-border bg-bg/60 p-3">
              <CardRenderer content={front} compact />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
            Back
          </label>
          <textarea
            rows={3}
            value={back}
            onChange={(e) => setBack(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Answer, explanation, code, or formula..."
            className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-ink outline-hidden transition-colors focus:border-accent"
          />
          {showPreview && back.trim() && (
            <div className="mt-2 rounded-xl border border-border bg-bg/60 p-3">
              <CardRenderer content={back} compact />
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Optional tags (comma-separated, e.g. networks, tcp)"
          className="min-w-[200px] flex-1 rounded-xl border border-border bg-bg px-3 py-2 text-xs text-ink outline-hidden transition-colors focus:border-accent"
        />

        <button
          type="button"
          disabled={saving || !front.trim() || !back.trim()}
          onClick={handleAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{saving ? "Adding..." : "Add Card"}</span>
          <kbd className="hidden rounded border border-white/25 bg-white/15 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
            ⌘↵
          </kbd>
        </button>
      </div>

      {error && (
        <p className="mt-2 text-xs text-rose-400">{error}</p>
      )}
    </section>
  );
}

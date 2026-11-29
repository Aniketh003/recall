"use client";

import { Eye, EyeOff, ImagePlus, Loader2, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { compressImageToDataUrl } from "@/lib/image-compress";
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
  const [uploadingSide, setUploadingSide] = useState<"front" | "back" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  async function insertImageFile(side: "front" | "back", file: File) {
    setError(null);
    setUploadingSide(side);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const snippet = `\n![diagram](${dataUrl})\n`;
      if (side === "front") {
        setFront((prev) => (prev ? `${prev}${snippet}` : snippet.trimStart()));
      } else {
        setBack((prev) => (prev ? `${prev}${snippet}` : snippet.trimStart()));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not process image."
      );
    } finally {
      setUploadingSide(null);
    }
  }

  async function handlePaste(
    side: "front" | "back",
    e: React.ClipboardEvent<HTMLTextAreaElement>
  ) {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imgItem = items.find((item) => item.type.startsWith("image/"));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await insertImageFile(side, file);
  }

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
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

        <div
          data-lenis-prevent
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6"
        >
          {preview ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-bg p-4">
                <span className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                  Front
                </span>
                <CardRenderer content={front} side="front" />
              </div>
              <div className="rounded-xl border border-border bg-bg p-4">
                <span className="mb-2 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                  Back
                </span>
                <CardRenderer content={back} side="back" />
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Front
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-hover hover:text-ink">
                    <ImagePlus className="h-3 w-3" />
                    <span>
                      {uploadingSide === "front" ? "Compressing..." : "Diagram"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void insertImageFile("front", f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  autoFocus
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  onPaste={(e) => void handlePaste("front", e)}
                  className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-ink outline-hidden focus:border-accent"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Back
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-hover hover:text-ink">
                    <ImagePlus className="h-3 w-3" />
                    <span>
                      {uploadingSide === "back" ? "Compressing..." : "Diagram"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void insertImageFile("back", f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <textarea
                  rows={5}
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  onPaste={(e) => void handlePaste("back", e)}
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

        <div className="flex flex-col-reverse gap-2.5 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitUpdate(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs text-ink-secondary transition-colors hover:border-amber-500/40 hover:text-amber-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset FSRS Progress
          </button>

          <div className="flex items-center justify-end gap-2">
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
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 sm:flex-none"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { Eye, EyeOff, ImagePlus, Loader2, RotateCcw } from "lucide-react";
import { useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Textarea } from "@/components/ui/Input";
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
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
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
      setConfirmResetOpen(false);
      onSaved(data.card);
      onClose();
    } catch {
      setError("Network error while updating card.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        size="xl"
        title="Edit Card"
        headerExtra={
          <Button
            variant="secondary"
            size="xs"
            leftIcon={
              preview ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )
            }
            onClick={() => setPreview((v) => !v)}
          >
            {preview ? "Edit Raw" : "Preview"}
          </Button>
        }
        footer={
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setConfirmResetOpen(true)}
            >
              Reset FSRS Progress
            </Button>

            <div className="flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="accent"
                size="sm"
                loading={saving}
                onClick={() => void submitUpdate(false)}
              >
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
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
                    {uploadingSide === "front" ? (
                      <Loader2 className="h-3 w-3 animate-spin text-accent" />
                    ) : (
                      <ImagePlus className="h-3 w-3" />
                    )}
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
                <Textarea
                  rows={3}
                  autoFocus
                  value={front}
                  onChange={(e) => setFront(e.target.value)}
                  onPaste={(e) => void handlePaste("front", e)}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Back
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary hover:bg-surface-hover hover:text-ink">
                    {uploadingSide === "back" ? (
                      <Loader2 className="h-3 w-3 animate-spin text-accent" />
                    ) : (
                      <ImagePlus className="h-3 w-3" />
                    )}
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
                <Textarea
                  rows={5}
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  onPaste={(e) => void handlePaste("back", e)}
                />
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Tags
                </label>
                <Input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="tag1, tag2"
                  className="py-2 text-xs"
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
      </Dialog>

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => submitUpdate(true)}
        loading={saving}
        tone="warning"
        title="Reset FSRS Progress?"
        confirmLabel="Reset Card & Save"
        description="This will reset the card's stability, difficulty, and review count back to New and save any content edits."
      />
    </>
  );
}

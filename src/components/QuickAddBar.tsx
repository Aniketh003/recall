"use client";

import { clsx } from "clsx";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
} from "lucide-react";
import { useRef, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { compressImageToDataUrl } from "@/lib/image-compress";
import type { Flashcard } from "@/lib/types";

interface QuickAddBarProps {
  deckId: string;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
  onCardAdded: (card: Flashcard) => void;
}

export function QuickAddBar({
  deckId,
  expanded,
  onExpandedChange,
  onCardAdded,
}: QuickAddBarProps) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingSide, setUploadingSide] = useState<"front" | "back" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const frontRef = useRef<HTMLTextAreaElement>(null);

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
      setShowPreview(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not process image."
      );
    } finally {
      setUploadingSide(null);
    }
  }

  function insertClozeTemplate() {
    const el = frontRef.current;
    if (!el) {
      setFront((prev) => `${prev}${prev ? " " : ""}{{c1::term::hint}}`);
      return;
    }
    const start = el.selectionStart ?? front.length;
    const end = el.selectionEnd ?? front.length;
    const selected = front.slice(start, end).trim();
    const snippet = selected ? `{{c1::${selected}}}` : "{{c1::answer::hint}}";
    const next = `${front.slice(0, start)}${snippet}${front.slice(end)}`;
    setFront(next);
    setShowPreview(true);
    window.requestAnimationFrame(() => {
      el.focus();
    });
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

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => {
          onExpandedChange(true);
          window.requestAnimationFrame(() => frontRef.current?.focus());
        }}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border-strong bg-surface/70 px-4 py-3 text-left transition-colors hover:border-accent/60 hover:bg-surface"
      >
        <span className="flex items-center gap-2.5 text-xs font-medium text-ink">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/15 text-accent">
            <Plus className="h-3.5 w-3.5" />
          </span>
          <span>Add a new flashcard to this deck</span>
        </span>
        <span className="flex items-center gap-2 text-xs text-ink-tertiary">
          <kbd className="hidden rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] sm:inline">
            N
          </kbd>
          <ChevronDown className="h-4 w-4" />
        </span>
      </button>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
            Quick Add Card
          </span>
          <span className="hidden font-mono text-[10px] text-ink-tertiary sm:inline">
            Markdown · {"{{c1::cloze}}"} · Paste diagrams · $LaTeX$
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            onClick={insertClozeTemplate}
            title="Wrap selection or insert cloze blank"
          >
            {"{{c1::cloze}}"}
          </Button>
          <Button
            variant="secondary"
            size="xs"
            leftIcon={
              showPreview ? (
                <EyeOff className="h-3 w-3" />
              ) : (
                <Eye className="h-3 w-3" />
              )
            }
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "Hide Preview" : "Preview"}
          </Button>
          <button
            type="button"
            onClick={() => onExpandedChange(false)}
            className="rounded-md p-1 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label="Collapse quick add"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
              Front
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink">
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
            ref={frontRef}
            rows={3}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => void handlePaste("front", e)}
            placeholder="Question, clinical vignette, {{c1::cloze}}, or paste an image..."
          />
          {showPreview && front.trim() && (
            <div className="mt-2 rounded-lg border border-border bg-bg/60 p-3">
              <CardRenderer content={front} side="front" compact />
            </div>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
              Back
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink">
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
            rows={3}
            value={back}
            onChange={(e) => setBack(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => void handlePaste("back", e)}
            placeholder="Answer, mechanism, structural notes, or paste diagram..."
          />
          {showPreview && back.trim() && (
            <div className="mt-2 rounded-lg border border-border bg-bg/60 p-3">
              <CardRenderer content={back} side="back" compact />
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Optional tags (e.g. cardiology, anatomy, concrete)"
          className={clsx(
            "w-full flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-xs text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent"
          )}
        />

        <Button
          variant="accent"
          size="md"
          loading={saving}
          disabled={!front.trim() || !back.trim()}
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={handleAdd}
        >
          <span>{saving ? "Adding..." : "Add Card"}</span>
          <kbd className="hidden rounded border border-white/25 bg-white/15 px-1.5 py-0.2 font-mono text-[10px] sm:inline">
            ⌘↵
          </kbd>
        </Button>
      </div>

      {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
    </section>
  );
}

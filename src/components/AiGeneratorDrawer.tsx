"use client";

import { clsx } from "clsx";
import {
  ArrowLeft,
  Check,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import type { DeckSummary } from "@/lib/types";

interface DraftCard {
  id: string;
  selected: boolean;
  editing: boolean;
  front: string;
  back: string;
  tags: string[];
}

interface AiGeneratorDrawerProps {
  open: boolean;
  decks: DeckSummary[];
  defaultDeckId?: string;
  onClose: () => void;
  onSaved: (deckId: string, insertedCount: number) => void;
}

type AiPresetId = "concise" | "medical" | "architecture" | "technical" | "exam";

const AI_PRESETS: Array<{
  id: AiPresetId;
  label: string;
  hint: string;
}> = [
  {
    id: "concise",
    label: "Concise Recall",
    hint: "Short atomic definitions & key facts",
  },
  {
    id: "medical",
    label: "Medical / Clinical",
    hint: "Vignettes, mechanisms & high-yield pearls",
  },
  {
    id: "architecture",
    label: "Architecture / Design",
    hint: "Systems, precedents, spans & materials",
  },
  {
    id: "technical",
    label: "Engineering / CS",
    hint: "Code behavior, invariants & tradeoffs",
  },
  {
    id: "exam",
    label: "Exam Q&A",
    hint: "Board & exam-style diagnostic questions",
  },
];

export function AiGeneratorDrawer(props: AiGeneratorDrawerProps) {
  if (!props.open) return null;
  return (
    <AiGeneratorDrawerInner
      key={props.defaultDeckId ?? "global"}
      decks={props.decks}
      defaultDeckId={props.defaultDeckId}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  );
}

function AiGeneratorDrawerInner({
  decks,
  defaultDeckId,
  onClose,
  onSaved,
}: Omit<AiGeneratorDrawerProps, "open">) {
  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<"topic" | "notes" | "pdf">("topic");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [count, setCount] = useState(10);
  const [style, setStyle] = useState<AiPresetId>("concise");

  const [targetMode, setTargetMode] = useState<"existing" | "new">(
    defaultDeckId || decks.length > 0 ? "existing" : "new"
  );
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    defaultDeckId ?? decks[0]?.id ?? ""
  );
  const [newDeckName, setNewDeckName] = useState("");

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleGenerate() {
    setError(null);
    setGenerating(true);

    try {
      let res: Response;
      if (mode === "pdf") {
        if (!pdfFile) {
          setError("Attach a PDF file first.");
          setGenerating(false);
          return;
        }
        const form = new FormData();
        form.append("mode", "pdf");
        form.append("file", pdfFile);
        form.append("topic", topic);
        form.append("count", String(count));
        form.append("style", style);
        res = await fetch("/api/ai/generate", {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch("/api/ai/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            topic,
            notes,
            count,
            style,
          }),
        });
      }

      const data = (await res.json()) as {
        cards?: Array<{ front: string; back: string; tags: string[] }>;
        error?: string;
      };

      if (!res.ok || !data.cards) {
        setError(data.error ?? "Failed to generate flashcards.");
        return;
      }

      setDrafts(
        data.cards.map((c, idx) => ({
          id: `${Date.now()}-${idx}`,
          selected: true,
          editing: false,
          front: c.front,
          back: c.back,
          tags: c.tags,
        }))
      );

      if (!newDeckName && targetMode === "new") {
        setNewDeckName(
          topic.trim() ||
            pdfFile?.name.replace(/\.pdf$/i, "") ||
            "AI Generated Deck"
        );
      }
      setStep(2);
    } catch {
      setError("Network error while calling Gemini.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveSelected() {
    const selected = drafts.filter(
      (d) => d.selected && d.front.trim() && d.back.trim()
    );
    if (selected.length === 0) {
      setError("Select at least one valid card to save.");
      return;
    }
    if (targetMode === "existing" && !selectedDeckId) {
      setError("Pick a destination deck or create a new one.");
      return;
    }
    if (targetMode === "new" && !newDeckName.trim()) {
      setError("Enter a name for the new deck.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckId: targetMode === "existing" ? selectedDeckId : undefined,
          newDeck:
            targetMode === "new"
              ? { name: newDeckName.trim(), accent: "violet" }
              : undefined,
          skipDuplicates: true,
          cards: selected.map((s) => ({
            front: s.front.trim(),
            back: s.back.trim(),
            tags: s.tags,
          })),
        }),
      });

      const data = (await res.json()) as {
        deckId?: string;
        insertedCount?: number;
        error?: string;
      };
      if (!res.ok || !data.deckId) {
        setError(data.error ?? "Failed to save cards.");
        return;
      }

      onSaved(data.deckId, data.insertedCount ?? selected.length);
      setDrafts([]);
      setTopic("");
      setNotes("");
      setPdfFile(null);
      onClose();
    } catch {
      setError("Network error while saving cards.");
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = drafts.filter((d) => d.selected).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Gemini AI Studio"
    >
      <div
        className="animate-page-enter flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-elevated text-accent">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-serif text-2xl tracking-tight">
                  AI Studio
                </h2>
                <p className="text-xs text-ink-secondary">
                  Gemini flashcard generator for topics, notes, and PDFs.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
              aria-label="Close AI Studio"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 2-Step Indicator */}
          <div className="mt-3.5 flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono transition-colors",
                step === 1
                  ? "border-accent/40 bg-accent/12 text-accent"
                  : "border-border bg-bg text-ink-secondary hover:text-ink"
              )}
            >
              <span>1. Source &amp; Preset</span>
            </button>
            <span className="text-ink-tertiary">→</span>
            <button
              type="button"
              disabled={drafts.length === 0}
              onClick={() => drafts.length > 0 && setStep(2)}
              className={clsx(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono transition-colors disabled:opacity-45",
                step === 2
                  ? "border-accent/40 bg-accent/12 text-accent"
                  : "border-border bg-bg text-ink-secondary"
              )}
            >
              <span>2. Review &amp; Save</span>
              {drafts.length > 0 && (
                <span className="text-[10px]">({drafts.length})</span>
              )}
            </button>
          </div>
        </div>

        <div
          data-lenis-prevent
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
        >
          {step === 1 ? (
            <>
              {/* Source Tabs */}
              <div>
                <label className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Input Source
                </label>
                <div className="inline-flex rounded-lg border border-border bg-bg p-0.5">
                  {(
                    [
                      { key: "topic", label: "Topic" },
                      { key: "notes", label: "Paste Notes" },
                      { key: "pdf", label: "Upload PDF" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setMode(item.key)}
                      className={clsx(
                        "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors",
                        mode === item.key
                          ? "bg-surface text-ink shadow-2xs"
                          : "text-ink-secondary hover:text-ink"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {mode === "topic" && (
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Topic or Concept
                  </label>
                  <Input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Postgres MVCC, Cardiac Action Potential, Concrete Creep"
                  />
                </div>
              )}

              {mode === "notes" && (
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Study Notes / Article Excerpt
                  </label>
                  <Textarea
                    rows={6}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Paste raw lecture notes, markdown docs, or code snippets..."
                  />
                </div>
              )}

              {mode === "pdf" && (
                <div className="space-y-3">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-bg/60 px-6 py-7 text-center transition-colors hover:border-accent">
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                    />
                    <FileUp className="mb-2 h-6 w-6 text-accent" />
                    <p className="text-sm font-medium text-ink">
                      {pdfFile
                        ? pdfFile.name
                        : "Choose a PDF document (up to 15 MB)"}
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Gemini reads slides, tables, code, and equations natively
                    </p>
                  </label>
                  <Input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Optional focus (e.g. Chapters 3-4, formulas only)"
                    className="py-2 text-xs"
                  />
                </div>
              )}

              {/* Card Count Segmented Picker */}
              <div>
                <label className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Card Count
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 10, 15, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      className={clsx(
                        "rounded-lg border py-2 font-mono text-xs font-medium transition-colors",
                        count === n
                          ? "border-accent bg-accent/12 text-accent"
                          : "border-border bg-bg text-ink-secondary hover:border-border-strong hover:text-ink"
                      )}
                    >
                      {n} cards
                    </button>
                  ))}
                </div>
              </div>

              {/* Domain Presets */}
              <div>
                <label className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Domain Preset
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {AI_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStyle(preset.id)}
                      className={clsx(
                        "rounded-xl border p-3 text-left transition-colors",
                        style === preset.id
                          ? "border-accent bg-accent/10"
                          : "border-border bg-bg hover:border-border-strong"
                      )}
                    >
                      <div className="text-xs font-semibold text-ink">
                        {preset.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-secondary">
                        {preset.hint}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {generating && (
                <div className="space-y-3 border-t border-border pt-4">
                  <div className="skeleton h-3 w-40 rounded" />
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="space-y-2.5 rounded-xl border border-border bg-bg p-3.5"
                    >
                      <div className="skeleton h-3 w-20 rounded" />
                      <div className="skeleton h-4 w-5/6 rounded" />
                      <div className="space-y-2 border-t border-border pt-2">
                        <div className="skeleton h-3 w-16 rounded" />
                        <div className="skeleton h-4 w-full rounded" />
                        <div className="skeleton h-4 w-2/3 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="success">
                    {selectedCount} of {drafts.length} selected
                  </Badge>
                  <Badge variant="neutral">{style}</Badge>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDrafts((prev) => {
                      const allSelected = prev.every((c) => c.selected);
                      return prev.map((c) => ({ ...c, selected: !allSelected }));
                    })
                  }
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {selectedCount === drafts.length
                    ? "Deselect all"
                    : "Select all"}
                </button>
              </div>

              {/* Save Destination */}
              <div className="rounded-xl border border-border bg-bg p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Save To Deck
                  </span>
                  {decks.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setTargetMode("existing")}
                        className={clsx(
                          "rounded-md px-2 py-0.5 transition-colors",
                          targetMode === "existing"
                            ? "bg-surface-elevated font-medium text-ink"
                            : "text-ink-secondary hover:text-ink"
                        )}
                      >
                        Existing
                      </button>
                      <button
                        type="button"
                        onClick={() => setTargetMode("new")}
                        className={clsx(
                          "inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors",
                          targetMode === "new"
                            ? "bg-surface-elevated font-medium text-ink"
                            : "text-ink-secondary hover:text-ink"
                        )}
                      >
                        <Plus className="h-3 w-3" /> New
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5">
                  {targetMode === "existing" && decks.length > 0 ? (
                    <Select
                      value={selectedDeckId}
                      onChange={(e) => setSelectedDeckId(e.target.value)}
                      className="w-full"
                    >
                      {decks.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.totalCards} cards)
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      type="text"
                      value={newDeckName}
                      onChange={(e) => setNewDeckName(e.target.value)}
                      placeholder="New deck name..."
                      className="bg-surface py-2 text-xs"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {drafts.map((card) => (
                  <div
                    key={card.id}
                    className={clsx(
                      "rounded-xl border p-3.5 transition-colors",
                      card.selected
                        ? "border-border-strong bg-bg"
                        : "border-border bg-bg/40 opacity-55"
                    )}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDrafts((prev) =>
                            prev.map((d) =>
                              d.id === card.id
                                ? { ...d, selected: !d.selected }
                                : d
                            )
                          )
                        }
                        className="inline-flex items-center gap-2 text-xs font-medium text-ink"
                      >
                        <span
                          className={clsx(
                            "flex h-4 w-4 items-center justify-center rounded border",
                            card.selected
                              ? "border-accent bg-accent text-white"
                              : "border-border-strong"
                          )}
                        >
                          {card.selected && <Check className="h-3 w-3" />}
                        </span>
                        Include card
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.id === card.id
                                  ? { ...d, editing: !d.editing }
                                  : d
                              )
                            )
                          }
                          className="rounded-md p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink"
                          aria-label="Edit draft card"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((prev) =>
                              prev.filter((d) => d.id !== card.id)
                            )
                          }
                          className="rounded-md p-1 text-ink-secondary hover:bg-rose-500/10 hover:text-rose-400"
                          aria-label="Remove draft card"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {card.editing ? (
                      <div className="space-y-2">
                        <Textarea
                          rows={2}
                          value={card.front}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.id === card.id
                                  ? { ...d, front: e.target.value }
                                  : d
                              )
                            )
                          }
                          className="bg-surface p-2 font-mono text-xs"
                        />
                        <Textarea
                          rows={3}
                          value={card.back}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.id === card.id
                                  ? { ...d, back: e.target.value }
                                  : d
                              )
                            )
                          }
                          className="bg-surface p-2 font-mono text-xs"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                            Front
                          </span>
                          <CardRenderer
                            content={card.front}
                            side="front"
                            compact
                          />
                        </div>
                        <div className="border-t border-border pt-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                            Back
                          </span>
                          <CardRenderer
                            content={card.back}
                            side="back"
                            compact
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {error}
            </p>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="border-t border-border bg-surface px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {step === 1 ? (
            <div className="flex items-center justify-between gap-2">
              {drafts.length > 0 ? (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setStep(2)}
                >
                  Back to Review ({drafts.length})
                </Button>
              ) : (
                <Button variant="secondary" size="md" onClick={onClose}>
                  Cancel
                </Button>
              )}

              <Button
                variant="accent"
                size="md"
                loading={generating}
                leftIcon={
                  generating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )
                }
                onClick={handleGenerate}
              >
                {generating
                  ? "Generating with Gemini..."
                  : drafts.length > 0
                    ? "Regenerate Cards"
                    : "Generate Preview"}
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="md"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setStep(1)}
              >
                Adjust Source
              </Button>

              <Button
                variant="accent"
                size="md"
                loading={saving}
                disabled={selectedCount === 0}
                onClick={handleSaveSelected}
              >
                {saving
                  ? "Saving..."
                  : `Add ${selectedCount} Card${selectedCount === 1 ? "" : "s"}`}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

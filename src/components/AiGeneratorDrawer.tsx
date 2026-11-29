"use client";

import {
  Check,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import type { DeckSummary } from "@/lib/types";
import { clsx } from "clsx";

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
  const [mode, setMode] = useState<"topic" | "notes" | "pdf">("topic");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [count, setCount] = useState(10);
  const [style, setStyle] = useState<
    "concise" | "medical" | "architecture" | "technical" | "exam"
  >("concise");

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
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif text-2xl tracking-tight">
                Gemini Generator
              </h2>
              <p className="text-xs text-ink-secondary">
                Topic, notes, or PDF → preview &amp; curate → save to deck
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label="Close generator"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          data-lenis-prevent
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {/* Input Mode */}
          <div className="inline-flex rounded-xl border border-border bg-bg p-1">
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
                  "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
                  mode === item.key
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mode === "topic" && (
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Topic or Concept
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Postgres MVCC & isolation levels, HTTP/3 QUIC"
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2.5 text-sm text-ink outline-hidden focus:border-accent"
              />
            </div>
          )}

          {mode === "notes" && (
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Study Notes / Article Excerpt
              </label>
              <textarea
                rows={6}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Paste raw lecture notes, markdown docs, or code snippets..."
                className="w-full rounded-xl border border-border bg-bg p-3.5 text-sm text-ink outline-hidden focus:border-accent"
              />
            </div>
          )}

          {mode === "pdf" && (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-bg/60 px-6 py-7 text-center transition-colors hover:border-accent">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                />
                <FileUp className="mb-2 h-6 w-6 text-accent" />
                <p className="text-sm font-medium text-ink">
                  {pdfFile ? pdfFile.name : "Choose a PDF document (up to 15 MB)"}
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  Gemini reads slides, tables, code, and equations natively
                </p>
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Optional focus (e.g. Chapters 3-4, formulas only)"
                className="w-full rounded-xl border border-border bg-bg px-3.5 py-2 text-xs text-ink outline-hidden focus:border-accent"
              />
            </div>
          )}

          {/* Controls */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Card Count
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
              >
                {[5, 10, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n} cards
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Style
              </label>
              <select
                value={style}
                onChange={(e) =>
                  setStyle(
                    e.target.value as
                      | "concise"
                      | "medical"
                      | "architecture"
                      | "technical"
                      | "exam"
                  )
                }
                className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
              >
                <option value="concise">Concise Recall</option>
                <option value="medical">Medical / Clinical</option>
                <option value="architecture">Architecture / Design</option>
                <option value="technical">Engineering / CS</option>
                <option value="exam">Exam Q&amp;A</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {drafts.length > 0 ? "Regenerate Cards" : "Generate Preview"}
              </>
            )}
          </button>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {error}
            </p>
          )}

          {/* Generating Skeleton Previews */}
          {generating && (
            <div className="space-y-3 border-t border-border pt-4">
              <div className="skeleton h-3 w-36 rounded" />
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 rounded-xl border border-border bg-bg p-3.5"
                >
                  <div className="skeleton h-3 w-20 rounded" />
                  <div className="skeleton h-4 w-5/6 rounded" />
                  <div className="border-t border-border pt-2 space-y-2">
                    <div className="skeleton h-3 w-16 rounded" />
                    <div className="skeleton h-4 w-full rounded" />
                    <div className="skeleton h-4 w-2/3 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Generated Drafts Preview */}
          {!generating && drafts.length > 0 && (
            <div className="space-y-4 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-ink-secondary">
                  {selectedCount} of {drafts.length} selected
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDrafts((prev) => {
                      const allSelected = prev.every((c) => c.selected);
                      return prev.map((c) => ({ ...c, selected: !allSelected }));
                    })
                  }
                  className="text-xs text-accent hover:underline"
                >
                  {selectedCount === drafts.length
                    ? "Deselect all"
                    : "Select all"}
                </button>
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
                    <div className="mb-2 flex items-center justify-between gap-2">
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
                          className="rounded-lg p-1 text-ink-secondary hover:bg-surface-hover hover:text-ink"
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
                          className="rounded-lg p-1 text-ink-secondary hover:bg-rose-500/10 hover:text-rose-400"
                          aria-label="Remove draft card"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {card.editing ? (
                      <div className="space-y-2">
                        <textarea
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
                          className="w-full rounded-lg border border-border bg-surface p-2 font-mono text-xs text-ink outline-hidden focus:border-accent"
                        />
                        <textarea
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
                          className="w-full rounded-lg border border-border bg-surface p-2 font-mono text-xs text-ink outline-hidden focus:border-accent"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                            Front
                          </span>
                          <CardRenderer content={card.front} compact />
                        </div>
                        <div className="border-t border-border pt-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                            Back
                          </span>
                          <CardRenderer content={card.back} compact />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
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
                          "rounded-md px-2 py-0.5",
                          targetMode === "existing"
                            ? "bg-surface-elevated font-medium text-ink"
                            : "text-ink-secondary"
                        )}
                      >
                        Existing
                      </button>
                      <button
                        type="button"
                        onClick={() => setTargetMode("new")}
                        className={clsx(
                          "inline-flex items-center gap-1 rounded-md px-2 py-0.5",
                          targetMode === "new"
                            ? "bg-surface-elevated font-medium text-ink"
                            : "text-ink-secondary"
                        )}
                      >
                        <Plus className="h-3 w-3" /> New
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5">
                  {targetMode === "existing" && decks.length > 0 ? (
                    <select
                      value={selectedDeckId}
                      onChange={(e) => setSelectedDeckId(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
                    >
                      {decks.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newDeckName}
                      onChange={(e) => setNewDeckName(e.target.value)}
                      placeholder="New deck name..."
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {drafts.length > 0 && (
          <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-hover"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving || selectedCount === 0}
              onClick={handleSaveSelected}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving
                ? "Saving..."
                : `Add ${selectedCount} Card${selectedCount === 1 ? "" : "s"} to Deck`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

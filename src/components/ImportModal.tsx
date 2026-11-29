"use client";

import {
  AlertCircle,
  Check,
  Download,
  FileText,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import {
  parseImportContent,
  type ImportDelimiter,
} from "@/lib/import-parser";
import type { DeckSummary } from "@/lib/types";
import { clsx } from "clsx";

interface ImportModalProps {
  open: boolean;
  decks: DeckSummary[];
  defaultDeckId?: string;
  onClose: () => void;
  onImported: (deckId: string, insertedCount: number) => void;
}

const DELIMITERS: Array<{ value: ImportDelimiter; label: string }> = [
  { value: "auto", label: "Auto-detect" },
  { value: "tab", label: "Tab (Anki .txt/.tsv)" },
  { value: "comma", label: "Comma (CSV)" },
  { value: "semicolon", label: "Semicolon (;)" },
  { value: "pipe", label: "Pipe (|)" },
  { value: "colon", label: "Double colon (::)" },
];

export function ImportModal(props: ImportModalProps) {
  if (!props.open) return null;
  return (
    <ImportModalInner
      key={props.defaultDeckId ?? "global"}
      decks={props.decks}
      defaultDeckId={props.defaultDeckId}
      onClose={props.onClose}
      onImported={props.onImported}
    />
  );
}

function ImportModalInner({
  decks,
  defaultDeckId,
  onClose,
  onImported,
}: Omit<ImportModalProps, "open">) {
  const [tab, setTab] = useState<"file" | "paste">("file");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [delimiter, setDelimiter] = useState<ImportDelimiter>("auto");
  const [targetMode, setTargetMode] = useState<"existing" | "new">(
    defaultDeckId || decks.length > 0 ? "existing" : "new"
  );
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    defaultDeckId ?? decks[0]?.id ?? ""
  );
  const [newDeckName, setNewDeckName] = useState("");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [showAllPreview, setShowAllPreview] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseImportContent(rawText, delimiter),
    [rawText, delimiter]
  );

  async function handleFile(file: File) {
    setError(null);
    setFileName(file.name);
    const text = await file.text();
    setRawText(text);
    if (!newDeckName && targetMode === "new") {
      setNewDeckName(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    }
  }

  async function handleImport() {
    if (parsed.cards.length === 0) {
      setError("No valid front/back cards were parsed yet.");
      return;
    }
    if (targetMode === "existing" && !selectedDeckId) {
      setError("Select a target deck or create a new one.");
      return;
    }
    if (targetMode === "new" && !newDeckName.trim()) {
      setError("Enter a name for the new deck.");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/cards/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckId: targetMode === "existing" ? selectedDeckId : undefined,
          newDeck:
            targetMode === "new"
              ? { name: newDeckName.trim(), accent: "indigo" }
              : undefined,
          skipDuplicates,
          cards: parsed.cards,
        }),
      });

      const data = (await res.json()) as {
        deckId?: string;
        insertedCount?: number;
        error?: string;
      };
      if (!res.ok || !data.deckId) {
        setError(data.error ?? "Failed to import cards.");
        return;
      }

      onImported(data.deckId, data.insertedCount ?? parsed.cards.length);
      setRawText("");
      setFileName(null);
      onClose();
    } catch {
      setError("Network error while importing cards.");
    } finally {
      setImporting(false);
    }
  }

  const previewCards = showAllPreview
    ? parsed.cards
    : parsed.cards.slice(0, 6);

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
          <div>
            <h2 className="font-serif text-2xl tracking-tight">Import Cards</h2>
            <p className="text-xs text-ink-secondary">
              Supports Anki exported `.txt` / `.tsv`, `.csv`, `.json`, or quick
              pasted pairs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          data-lenis-prevent
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {/* Source mode tabs */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-border bg-bg p-1">
              <button
                type="button"
                onClick={() => setTab("file")}
                className={clsx(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === "file"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setTab("paste")}
                className={clsx(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  tab === "paste"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                Paste Text
              </button>
            </div>

            <select
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value as ImportDelimiter)}
              className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs text-ink outline-hidden focus:border-accent"
              aria-label="Delimiter"
            >
              {DELIMITERS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          {tab === "file" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              className={clsx(
                "flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition-colors",
                isDragging
                  ? "border-accent bg-accent/5"
                  : "border-border-strong bg-bg/60 hover:border-accent/60"
              )}
            >
              <input
                type="file"
                accept=".txt,.tsv,.csv,.json,text/plain,text/csv,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              {fileName ? (
                <>
                  <FileText className="mb-2 h-7 w-7 text-accent" />
                  <p className="text-sm font-medium text-ink">{fileName}</p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Drop another file or click to replace
                  </p>
                </>
              ) : (
                <>
                  <Download className="mb-2 h-7 w-7 text-ink-secondary" />
                  <p className="text-sm font-medium text-ink">
                    Drop your Anki `.txt`, `.tsv`, `.csv`, or `.json` file here
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    In desktop Anki: File → Export → Notes in Plain Text (.txt)
                  </p>
                </>
              )}
            </label>
          ) : (
            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Paste cards — one per line (Tab, ::, |, CSV, or JSON array):\nWhat is idempotency? :: Repeating a request produces the same state\nWhat is LRU? :: Least Recently Used cache eviction policy`}
              className="w-full rounded-xl border border-border bg-bg p-3.5 font-mono text-xs text-ink outline-hidden transition-colors focus:border-accent"
            />
          )}

          {/* Target Deck */}
          <div className="rounded-xl border border-border bg-bg/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Destination Deck
              </span>
              {decks.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setTargetMode("existing")}
                    className={clsx(
                      "rounded-lg px-2.5 py-1 transition-colors",
                      targetMode === "existing"
                        ? "bg-surface-elevated font-medium text-ink"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    Existing Deck
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetMode("new")}
                    className={clsx(
                      "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors",
                      targetMode === "new"
                        ? "bg-surface-elevated font-medium text-ink"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Plus className="h-3 w-3" /> New Deck
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3">
              {targetMode === "existing" && decks.length > 0 ? (
                <select
                  value={selectedDeckId}
                  onChange={(e) => setSelectedDeckId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
                >
                  {decks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.totalCards} cards)
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={newDeckName}
                  onChange={(e) => setNewDeckName(e.target.value)}
                  placeholder="New deck title..."
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink outline-hidden focus:border-accent"
                />
              )}
            </div>

            <label className="mt-3 flex items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-indigo-500"
              />
              Skip cards whose Front already exists in the destination deck
            </label>
          </div>

          {/* Parsed Preview */}
          {rawText.trim() && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-500 dark:text-emerald-300">
                    <Check className="h-3 w-3" />
                    {parsed.cards.length} cards ready
                  </span>
                  <span className="font-mono text-[11px] uppercase text-ink-tertiary">
                    Format: {parsed.format}
                  </span>
                </div>

                {parsed.cards.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPreview((v) => !v)}
                    className="text-xs text-accent hover:underline"
                  >
                    {showAllPreview
                      ? "Show fewer"
                      : `Preview all ${parsed.cards.length}`}
                  </button>
                )}
              </div>

              {parsed.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}

              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-bg/40">
                {previewCards.map((card, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2"
                  >
                    <div className="min-w-0">
                      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                        Front
                      </span>
                      <CardRenderer content={card.front} compact />
                    </div>
                    <div className="min-w-0 border-t border-border pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                        Back
                      </span>
                      <CardRenderer content={card.back} compact />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || parsed.cards.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {importing
              ? "Importing..."
              : `Import ${parsed.cards.length} Card${parsed.cards.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

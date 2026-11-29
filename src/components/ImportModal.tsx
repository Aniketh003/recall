"use client";

import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Plus,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { parseApkgFile, type ApkgParseResult } from "@/lib/apkg-parser";
import {
  parseImportContent,
  type ImportDelimiter,
  type ParsedCard,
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

const MAX_CHUNK_CARDS = 40;
const MAX_CHUNK_BYTES = 1_200_000;

function chunkCardsForUpload(cards: ParsedCard[]): ParsedCard[][] {
  const chunks: ParsedCard[][] = [];
  let current: ParsedCard[] = [];
  let currentBytes = 0;

  for (const card of cards) {
    const estimatedBytes = card.front.length + card.back.length + card.tags.join(",").length + 64;
    const exceedsCards = current.length >= MAX_CHUNK_CARDS;
    const exceedsBytes = current.length > 0 && currentBytes + estimatedBytes > MAX_CHUNK_BYTES;

    if (exceedsCards || exceedsBytes) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }

    current.push(card);
    currentBytes += estimatedBytes;
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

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
  const [apkgResult, setApkgResult] = useState<ApkgParseResult | null>(null);
  const [parsingApkg, setParsingApkg] = useState<{
    stage: string;
    percent: number;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const textParsed = useMemo(
    () => parseImportContent(rawText, delimiter),
    [rawText, delimiter]
  );

  const activeCards = apkgResult ? apkgResult.cards : textParsed.cards;
  const activeFormat = apkgResult ? apkgResult.format : textParsed.format;
  const activeWarnings = apkgResult ? apkgResult.warnings : textParsed.warnings;
  const hasParsedContent = Boolean(apkgResult || rawText.trim());

  async function handleFile(file: File) {
    setError(null);
    setFileName(file.name);
    setShowAllPreview(false);

    if (file.name.toLowerCase().endsWith(".apkg")) {
      setRawText("");
      setApkgResult(null);
      setParsingApkg({ stage: "Opening .apkg archive...", percent: 5 });

      try {
        const result = await parseApkgFile(file, (stage, percent) => {
          setParsingApkg({ stage, percent });
        });
        setApkgResult(result);
        setNewDeckName(result.deckName);
        if (!defaultDeckId) {
          setTargetMode("new");
        }
      } catch (err) {
        setApkgResult(null);
        setError(
          err instanceof Error
            ? err.message
            : "Could not parse this Anki .apkg package."
        );
      } finally {
        setParsingApkg(null);
      }
      return;
    }

    setApkgResult(null);
    setParsingApkg(null);
    const text = await file.text();
    setRawText(text);
    if (!newDeckName && targetMode === "new") {
      setNewDeckName(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    }
  }

  async function handleImport() {
    if (activeCards.length === 0) {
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
    setUploadProgress({ done: 0, total: activeCards.length });

    try {
      const chunks = chunkCardsForUpload(activeCards);
      let resolvedDeckId = targetMode === "existing" ? selectedDeckId : "";
      let totalInserted = 0;
      let processedCount = 0;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const isFirstChunk = i === 0;

        const res = await fetch("/api/cards/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deckId: resolvedDeckId || undefined,
            newDeck:
              isFirstChunk && targetMode === "new"
                ? { name: newDeckName.trim(), accent: "indigo" }
                : undefined,
            skipDuplicates,
            cards: chunk,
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

        resolvedDeckId = data.deckId;
        totalInserted += data.insertedCount ?? chunk.length;
        processedCount += chunk.length;
        setUploadProgress({ done: processedCount, total: activeCards.length });
      }

      if (!resolvedDeckId) {
        setError("Failed to determine destination deck.");
        return;
      }

      onImported(resolvedDeckId, totalInserted);
      setRawText("");
      setFileName(null);
      setApkgResult(null);
      onClose();
    } catch {
      setError("Network error while importing cards.");
    } finally {
      setImporting(false);
      setUploadProgress(null);
    }
  }

  const previewCards = showAllPreview
    ? activeCards
    : activeCards.slice(0, 6);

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
              Supports official Anki Shared Decks (`.apkg`), `.txt`/`.tsv`,
              `.csv`, `.json`, or pasted pairs.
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
                Upload File (.apkg / Text)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("paste");
                  setApkgResult(null);
                  setFileName(null);
                }}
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

            {!apkgResult && (
              <select
                value={delimiter}
                onChange={(e) =>
                  setDelimiter(e.target.value as ImportDelimiter)
                }
                className="rounded-xl border border-border bg-bg px-3 py-1.5 text-xs text-ink outline-hidden focus:border-accent"
                aria-label="Delimiter"
              >
                {DELIMITERS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {tab === "file" ? (
            <div className="space-y-2.5">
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
                  "flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-7 text-center transition-colors",
                  isDragging
                    ? "border-accent bg-accent/5"
                    : "border-border-strong bg-bg/60 hover:border-accent/60"
                )}
              >
                <input
                  type="file"
                  accept=".apkg,.txt,.tsv,.csv,.json,application/zip,text/plain,text/csv,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFile(f);
                  }}
                />
                {parsingApkg ? (
                  <>
                    <Loader2 className="mb-2 h-7 w-7 animate-spin text-accent" />
                    <p className="text-sm font-medium text-ink">{fileName}</p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {parsingApkg.stage}
                    </p>
                    <div className="mt-3 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-hover">
                      <div
                        className="h-full rounded-full bg-accent transition-all duration-200"
                        style={{ width: `${parsingApkg.percent}%` }}
                      />
                    </div>
                  </>
                ) : fileName ? (
                  <>
                    {apkgResult ? (
                      <Package className="mb-2 h-7 w-7 text-accent" />
                    ) : (
                      <FileText className="mb-2 h-7 w-7 text-accent" />
                    )}
                    <p className="text-sm font-medium text-ink">{fileName}</p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Drop another file or click to replace
                    </p>
                  </>
                ) : (
                  <>
                    <Download className="mb-2 h-7 w-7 text-ink-secondary" />
                    <p className="text-sm font-medium text-ink">
                      Drop an Anki `.apkg` deck, `.txt`, `.tsv`, `.csv`, or
                      `.json` file here
                    </p>
                    <p className="mt-1 text-xs text-ink-secondary">
                      Works seamlessly with AnkiWeb shared decks (images,
                      cloze, tags, and `.anki21b` supported)
                    </p>
                  </>
                )}
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-tertiary">
                <span>
                  Parsed directly in your browser before uploading in fast
                  batches.
                </span>
                <a
                  href="https://ankiweb.net/shared/decks"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Browse official AnkiWeb shared decks
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => {
                setApkgResult(null);
                setRawText(e.target.value);
              }}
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

          {/* Upload Progress */}
          {uploadProgress && (
            <div className="rounded-xl border border-accent/30 bg-accent/5 px-4 py-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-ink">
                  Uploading cards to Recall...
                </span>
                <span className="font-mono text-ink-secondary">
                  {uploadProgress.done} / {uploadProgress.total}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (uploadProgress.done / Math.max(1, uploadProgress.total)) *
                        100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Parsed Preview */}
          {hasParsedContent && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-500 dark:text-emerald-300">
                    <Check className="h-3 w-3" />
                    {activeCards.length} cards ready
                  </span>
                  <span className="font-mono text-[11px] uppercase text-ink-tertiary">
                    Format: {activeFormat}
                  </span>
                  {apkgResult && apkgResult.imageCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                      <ImageIcon className="h-3 w-3 text-accent" />
                      {apkgResult.imageCount} diagram
                      {apkgResult.imageCount === 1 ? "" : "s"} embedded
                    </span>
                  )}
                  {apkgResult && apkgResult.subDeckCount > 1 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                      <Layers className="h-3 w-3 text-accent" />
                      {apkgResult.subDeckCount} sub-decks
                    </span>
                  )}
                </div>

                {activeCards.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPreview((v) => !v)}
                    className="text-xs text-accent hover:underline"
                  >
                    {showAllPreview
                      ? "Show fewer"
                      : `Preview all ${activeCards.length}`}
                  </button>
                )}
              </div>

              {activeWarnings.map((w, idx) => (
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
                      <CardRenderer
                        content={card.front}
                        side="front"
                        compact
                      />
                    </div>
                    <div className="min-w-0 border-t border-border pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                        Back
                      </span>
                      <CardRenderer content={card.back} side="back" compact />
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
            disabled={importing || Boolean(parsingApkg) || activeCards.length === 0}
            onClick={handleImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {importing && uploadProgress
              ? `Importing ${uploadProgress.done} / ${uploadProgress.total}...`
              : importing
                ? "Importing..."
                : `Import ${activeCards.length} Card${activeCards.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

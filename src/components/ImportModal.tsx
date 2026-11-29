"use client";

import { clsx } from "clsx";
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
} from "lucide-react";
import { useMemo, useState } from "react";
import { CardRenderer } from "@/components/CardRenderer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { parseApkgFile, type ApkgParseResult } from "@/lib/apkg-parser";
import {
  parseImportContent,
  type ImportDelimiter,
  type ParsedCard,
} from "@/lib/import-parser";
import type { DeckSummary } from "@/lib/types";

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
const UPLOAD_CONCURRENCY = 3;

function normalizeFrontKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function chunkCardsForUpload(cards: ParsedCard[]): ParsedCard[][] {
  const chunks: ParsedCard[][] = [];
  let current: ParsedCard[] = [];
  let currentBytes = 0;

  for (const card of cards) {
    const estimatedBytes =
      card.front.length + card.back.length + card.tags.join(",").length + 64;
    const exceedsCards = current.length >= MAX_CHUNK_CARDS;
    const exceedsBytes =
      current.length > 0 && currentBytes + estimatedBytes > MAX_CHUNK_BYTES;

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

    try {
      let cardsToUpload = activeCards;
      if (skipDuplicates) {
        const seenFronts = new Set<string>();
        const deduped: ParsedCard[] = [];
        for (const card of activeCards) {
          const key = normalizeFrontKey(card.front);
          if (seenFronts.has(key)) continue;
          seenFronts.add(key);
          deduped.push(card);
        }
        cardsToUpload = deduped;
      }

      if (cardsToUpload.length === 0) {
        setError("No unique cards remaining to import.");
        return;
      }

      setUploadProgress({ done: 0, total: cardsToUpload.length });

      const chunks = chunkCardsForUpload(cardsToUpload);
      let resolvedDeckId = targetMode === "existing" ? selectedDeckId : "";
      let totalInserted = 0;
      let processedCount = 0;
      const shouldSkipDbDuplicates = targetMode === "existing" && skipDuplicates;

      const sendChunk = async (chunk: ParsedCard[], isFirstChunk: boolean) => {
        const res = await fetch("/api/cards/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deckId: resolvedDeckId || undefined,
            newDeck:
              isFirstChunk && targetMode === "new"
                ? { name: newDeckName.trim(), accent: "indigo" }
                : undefined,
            skipDuplicates: shouldSkipDbDuplicates,
            cards: chunk,
          }),
        });

        const data = (await res.json()) as {
          deckId?: string;
          insertedCount?: number;
          error?: string;
        };

        if (!res.ok || !data.deckId) {
          throw new Error(data.error ?? "Failed to import cards.");
        }

        return data;
      };

      const firstData = await sendChunk(chunks[0], true);
      resolvedDeckId = firstData.deckId ?? resolvedDeckId;
      totalInserted += firstData.insertedCount ?? chunks[0].length;
      processedCount += chunks[0].length;
      setUploadProgress({ done: processedCount, total: cardsToUpload.length });

      if (chunks.length > 1) {
        let nextIndex = 1;
        const workerCount = Math.min(UPLOAD_CONCURRENCY, chunks.length - 1);
        await Promise.all(
          Array.from({ length: workerCount }, async () => {
            while (true) {
              const idx = nextIndex;
              nextIndex++;
              if (idx >= chunks.length) break;
              const chunk = chunks[idx];
              const data = await sendChunk(chunk, false);
              totalInserted += data.insertedCount ?? chunk.length;
              processedCount += chunk.length;
              setUploadProgress({
                done: processedCount,
                total: cardsToUpload.length,
              });
            }
          })
        );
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
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Network error while importing cards."
      );
    } finally {
      setImporting(false);
      setUploadProgress(null);
    }
  }

  const previewCards = showAllPreview ? activeCards : activeCards.slice(0, 6);

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      icon={<Download className="h-4 w-4" />}
      title="Import Cards"
      description="Drop an official Anki Shared Deck (.apkg), exported text (.txt/.tsv), CSV, or JSON."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="accent"
            size="sm"
            loading={importing}
            disabled={Boolean(parsingApkg) || activeCards.length === 0}
            onClick={handleImport}
          >
            {importing && uploadProgress
              ? `Importing ${uploadProgress.done} / ${uploadProgress.total}...`
              : importing
                ? "Importing..."
                : `Import ${activeCards.length} Card${activeCards.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Source mode tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-border bg-bg p-0.5">
            <button
              type="button"
              onClick={() => setTab("file")}
              className={clsx(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                tab === "file"
                  ? "bg-surface text-ink shadow-2xs"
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
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                tab === "paste"
                  ? "bg-surface text-ink shadow-2xs"
                  : "text-ink-secondary hover:text-ink"
              )}
            >
              Paste Text
            </button>
          </div>

          {!apkgResult && (
            <Select
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value as ImportDelimiter)}
              className="py-1.5"
              aria-label="Delimiter"
            >
              {DELIMITERS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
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
                "flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-7 text-center transition-colors",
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
                    Drop an Anki .apkg deck, .txt, .tsv, .csv, or .json file here
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Images, Cloze deletions, sub-deck tags, and modern .anki21b
                    packages supported
                  </p>
                </>
              )}
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-tertiary">
              <span>
                Unpacked privately in your browser, then uploaded in fast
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
          <Textarea
            rows={6}
            value={rawText}
            onChange={(e) => {
              setApkgResult(null);
              setRawText(e.target.value);
            }}
            placeholder={`Paste cards — one per line (Tab, ::, |, CSV, or JSON array):\nWhat is idempotency? :: Repeating a request produces the same state\nWhat is LRU? :: Least Recently Used cache eviction policy`}
            className="font-mono text-xs"
          />
        )}

        {/* Target Deck */}
        <div className="rounded-xl border border-border bg-bg/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
              Destination Deck
            </span>
            {decks.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTargetMode("existing")}
                  className={clsx(
                    "rounded-md px-2.5 py-1 transition-colors",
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
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors",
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
                placeholder="New deck title..."
                className="bg-surface"
              />
            )}
          </div>

          <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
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
              <span className="font-mono text-ink-secondary tabular-nums">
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
                <Badge variant="success">
                  <Check className="h-3 w-3" />
                  {activeCards.length} cards ready
                </Badge>
                <Badge variant="neutral">{activeFormat}</Badge>
                {apkgResult && apkgResult.imageCount > 0 && (
                  <Badge variant="neutral">
                    <ImageIcon className="h-3 w-3 text-accent" />
                    {apkgResult.imageCount} diagram
                    {apkgResult.imageCount === 1 ? "" : "s"}
                  </Badge>
                )}
                {apkgResult && apkgResult.subDeckCount > 1 && (
                  <Badge variant="neutral">
                    <Layers className="h-3 w-3 text-accent" />
                    {apkgResult.subDeckCount} sub-decks
                  </Badge>
                )}
              </div>

              {activeCards.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllPreview((v) => !v)}
                  className="text-xs font-medium text-accent hover:underline"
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
                    <CardRenderer content={card.front} side="front" compact />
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
          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

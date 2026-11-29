"use client";

import {
  ArrowUpRight,
  BookOpen,
  Download,
  Flame,
  FolderOpen,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { CommandPalette } from "@/components/CommandPalette";
import { DeckModal } from "@/components/DeckModal";
import { ImportModal } from "@/components/ImportModal";
import { MixDecksModal } from "@/components/MixDecksModal";
import { Navbar } from "@/components/Navbar";
import { useToast } from "@/components/ToastProvider";
import { ACCENT_META } from "@/lib/accents";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary, StatsSummary } from "@/lib/types";
import { clsx } from "clsx";

interface DeckDashboardProps {
  initialDecks: DeckSummary[];
  initialStats: StatsSummary;
  authEnabled: boolean;
}

export function DeckDashboard({
  initialDecks,
  initialStats,
  authEnabled,
}: DeckDashboardProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [decks, setDecks] = useState<DeckSummary[]>(initialDecks);
  const [stats, setStats] = useState<StatsSummary>(initialStats);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState<string | null>(null);

  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<DeckSummary | null>(null);
  const [mixOpen, setMixOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [menuDeckId, setMenuDeckId] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCommandOpen(false);
        setMenuDeckId(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refreshAll() {
    setRefreshing(true);
    try {
      const [decksRes, statsRes] = await Promise.all([
        fetch("/api/decks"),
        fetch("/api/stats"),
      ]);
      if (decksRes.ok) {
        const d = (await decksRes.json()) as { decks: DeckSummary[] };
        setDecks(d.decks);
      }
      if (statsRes.ok) {
        const s = (await statsRes.json()) as StatsSummary;
        setStats(s);
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDeleteDeck(deck: DeckSummary) {
    setMenuDeckId(null);
    if (!window.confirm(`Delete "${deck.name}" and all ${deck.totalCards} cards?`)) {
      return;
    }
    setDeletingDeckId(deck.id);
    try {
      const res = await fetch(`/api/decks/${deck.id}`, { method: "DELETE" });
      if (res.ok) {
        setDecks((prev) => prev.filter((d) => d.id !== deck.id));
        toast(`Deleted "${deck.name}"`, "success");
        void refreshAll();
      } else {
        toast("Failed to delete deck", "error");
      }
    } catch {
      toast("Network error while deleting deck", "error");
    } finally {
      setDeletingDeckId(null);
    }
  }

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    );
  }, [decks, search]);

  const totalDue = useMemo(
    () => decks.reduce((sum, d) => sum + d.dueCount, 0),
    [decks]
  );

  return (
    <div className="min-h-screen bg-bg text-ink">
      <Navbar
        streakDays={stats.streakDays}
        totalDue={totalDue}
        authEnabled={authEnabled}
        onOpenMix={() => setMixOpen(true)}
        onOpenImport={() => setImportOpen(true)}
        onOpenAi={() => setAiOpen(true)}
        onOpenCommand={() => setCommandOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Editorial Hero Summary */}
        <section className="flex flex-col justify-between gap-6 border-b border-border pb-8 lg:flex-row lg:items-end">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-ink-tertiary">
              <span>Spaced Repetition</span>
              <span>·</span>
              <span>MongoDB Atlas</span>
              {refreshing && (
                <span className="inline-flex items-center gap-1 text-accent">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
            </div>
            <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
              {totalDue > 0 ? (
                <>
                  <span className="italic text-accent">{totalDue}</span>{" "}
                  card{totalDue === 1 ? "" : "s"} due today.
                </>
              ) : (
                <>
                  All caught up <span className="italic text-emerald-400">for today.</span>
                </>
              )}
            </h1>
            <p className="max-w-xl text-sm text-ink-secondary">
              Front &amp; back flashcards powered by FSRS. Keep sessions crisp with
              keyboard shortcuts, Markdown, code blocks, and LaTeX.
            </p>
          </div>

          {/* Stats + 12-week activity */}
          <div className="flex flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:min-w-[310px]">
            <div className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-1.5 whitespace-nowrap text-ink-secondary">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  <strong className="font-semibold text-ink">
                    {stats.streakDays}d
                  </strong>{" "}
                  streak
                </span>
              </div>
              <div className="whitespace-nowrap text-ink-secondary">
                <strong className="font-semibold text-ink">
                  {stats.reviewedToday}
                </strong>{" "}
                today
              </div>
              <div className="whitespace-nowrap text-ink-secondary">
                {stats.retentionRate7d !== null ? (
                  <>
                    <strong className="font-semibold text-ink">
                      {stats.retentionRate7d}%
                    </strong>{" "}
                    7d recall
                  </>
                ) : (
                  <span className="text-ink-tertiary">New session</span>
                )}
              </div>
            </div>

            {/* 12-week mini heatmap */}
            <div className="overflow-x-auto pb-0.5">
              <div
                className="grid w-max grid-flow-col grid-rows-7 gap-1 pt-1"
                title="Last 12 weeks review activity"
              >
                {stats.heatmap.map((cell) => {
                  const level =
                    cell.count === 0
                      ? "bg-surface-elevated"
                      : cell.count < 5
                        ? "bg-indigo-500/35"
                        : cell.count < 15
                          ? "bg-indigo-500/65"
                          : "bg-indigo-400";
                  return (
                    <div
                      key={cell.date}
                      title={`${cell.date}: ${cell.count} reviews`}
                      className={clsx("h-2.5 w-2.5 rounded-[3px]", level)}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Action Toolbar */}
        <section className="mt-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm sm:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter decks..."
              className="w-full rounded-xl border border-border bg-surface py-2.5 pr-3 pl-9 text-sm text-ink outline-hidden transition-colors focus:border-accent sm:py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            {decks.some((d) => d.totalCards > 0) && (
              <button
                type="button"
                onClick={() => setMixOpen(true)}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover"
              >
                <Shuffle className="h-3.5 w-3.5 text-accent" />
                Mix Decks
              </button>
            )}

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5 text-ink-secondary" />
              Import
            </button>

            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-accent/60 hover:bg-surface-hover"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              AI Generate
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingDeck(null);
                setDeckModalOpen(true);
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-4 text-xs font-medium text-white transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              New Deck
            </button>
          </div>
        </section>

        {/* Deck Grid */}
        {filteredDecks.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
            <p className="font-serif text-2xl text-ink">
              {decks.length === 0
                ? "Create your first deck"
                : "No decks match your filter"}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary">
              {decks.length === 0
                ? "Start from scratch, import an Anki .txt/.csv deck, or generate cards from notes or a PDF with Gemini."
                : "Try a different search term or clear the filter."}
            </p>
          </div>
        ) : (
          <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredDecks.map((deck) => {
              const accent = ACCENT_META[deck.accent];
              const total = Math.max(1, deck.totalCards);
              const masteredPct = Math.round((deck.masteredCount / total) * 100);
              const learningPct = Math.round((deck.learningCount / total) * 100);

              return (
                <article
                  key={deck.id}
                  className={clsx(
                    "group relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 transition-all hover:border-border-strong",
                    deletingDeckId === deck.id && "pointer-events-none opacity-55"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2.5">
                      <Link
                        href={`/decks/${deck.id}`}
                        className="flex min-w-0 flex-1 items-center gap-2.5"
                      >
                        <span
                          className={clsx(
                            "h-2.5 w-2.5 shrink-0 rounded-full",
                            accent.dot
                          )}
                        />
                        <h2 className="truncate font-serif text-xl tracking-tight text-ink transition-colors group-hover:text-accent sm:text-2xl">
                          {deck.name}
                        </h2>
                      </Link>

                      <div className="relative flex shrink-0 items-center gap-1.5">
                        {deck.dueCount > 0 && (
                          <span
                            className={clsx(
                              "shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums",
                              accent.softBg,
                              accent.text
                            )}
                          >
                            {deck.dueCount} due
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={deletingDeckId === deck.id}
                          onClick={() =>
                            setMenuDeckId((cur) =>
                              cur === deck.id ? null : deck.id
                            )
                          }
                          className="shrink-0 rounded-lg p-1 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
                          aria-label="Deck options"
                        >
                          {deletingDeckId === deck.id ? (
                            <Loader2 className="h-4 w-4 animate-spin text-accent" />
                          ) : (
                            <MoreHorizontal className="h-4 w-4" />
                          )}
                        </button>

                        {menuDeckId === deck.id && (
                          <div className="absolute top-8 right-0 z-20 w-40 rounded-xl border border-border bg-surface-elevated p-1 shadow-xl">
                            <button
                              type="button"
                              onClick={() => {
                                setMenuDeckId(null);
                                setEditingDeck(deck);
                                setDeckModalOpen(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                            >
                              <Pencil className="h-3.5 w-3.5 text-ink-secondary" />
                              Edit Deck
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteDeck(deck)}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Deck
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-ink-secondary">
                      {deck.description || "Front & back flashcard deck."}
                    </p>
                  </div>

                  <div className="mt-5 space-y-3">
                    {/* Mastery Progress Bar */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-tertiary tabular-nums">
                        <span className="whitespace-nowrap">
                          {deck.totalCards} cards
                        </span>
                        <span className="truncate whitespace-nowrap">
                          {deck.masteredCount} mastered · {deck.newCount} new
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                        {deck.totalCards > 0 && (
                          <>
                            <div
                              className={clsx("h-full", accent.bar)}
                              style={{ width: `${masteredPct}%` }}
                            />
                            <div
                              className="h-full bg-ink-tertiary/45"
                              style={{ width: `${learningPct}%` }}
                            />
                          </>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={
                          deck.dueCount > 0
                            ? `/decks/${deck.id}/study`
                            : `/decks/${deck.id}/study?mode=cram`
                        }
                        className={clsx(
                          "inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-medium transition-opacity hover:opacity-90",
                          deck.totalCards === 0
                            ? "pointer-events-none border border-border bg-bg text-ink-tertiary opacity-50"
                            : deck.dueCount > 0
                              ? "bg-ink text-bg"
                              : "border border-border bg-bg text-ink hover:border-border-strong"
                        )}
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" />
                        {deck.dueCount > 0
                          ? `Study (${deck.dueCount})`
                          : "Cram Deck"}
                      </Link>

                      <Link
                        href={`/decks/${deck.id}`}
                        className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-border bg-bg px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Cards
                        <ArrowUpRight className="h-3 w-3 opacity-60" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      <DeckModal
        open={deckModalOpen}
        initialDeck={editingDeck}
        onClose={() => setDeckModalOpen(false)}
        onSaved={(savedDeck) => {
          toast(
            editingDeck
              ? `Updated "${savedDeck.name}"`
              : `Created "${savedDeck.name}"`,
            "success"
          );
          void refreshAll();
        }}
      />

      <ImportModal
        open={importOpen}
        decks={decks}
        onClose={() => setImportOpen(false)}
        onImported={(deckId, insertedCount) => {
          toast(
            `Imported ${insertedCount} card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          void refreshAll();
          emitNavStart();
          router.push(`/decks/${deckId}`);
        }}
      />

      <AiGeneratorDrawer
        open={aiOpen}
        decks={decks}
        onClose={() => setAiOpen(false)}
        onSaved={(deckId, insertedCount) => {
          toast(
            `Added ${insertedCount} AI card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          void refreshAll();
          emitNavStart();
          router.push(`/decks/${deckId}`);
        }}
      />

      <MixDecksModal
        open={mixOpen}
        decks={decks}
        onClose={() => setMixOpen(false)}
      />

      <CommandPalette
        open={commandOpen}
        decks={decks}
        onClose={() => setCommandOpen(false)}
        onNewDeck={() => {
          setEditingDeck(null);
          setDeckModalOpen(true);
        }}
        onOpenMix={() => setMixOpen(true)}
        onOpenImport={() => setImportOpen(true)}
        onOpenAi={() => setAiOpen(true)}
      />
    </div>
  );
}

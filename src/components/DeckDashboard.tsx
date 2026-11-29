"use client";

import { clsx } from "clsx";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Flame,
  FolderOpen,
  FolderTree as FolderTreeIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { AppShell } from "@/components/AppShell";
import { DeckModal } from "@/components/DeckModal";
import { FolderTree } from "@/components/FolderTree";
import { ImportModal } from "@/components/ImportModal";
import { MixDecksModal } from "@/components/MixDecksModal";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Input";
import { ACCENT_META } from "@/lib/accents";
import type { SessionRole } from "@/lib/auth";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary, StatsSummary } from "@/lib/types";

interface DeckDashboardProps {
  initialDecks: DeckSummary[];
  initialStats: StatsSummary;
  authEnabled: boolean;
  sessionRole?: SessionRole;
  canUseAi?: boolean;
  initialAction?: "mix" | "import" | "ai" | "new";
}

type DeckFilter = "all" | "due" | "new" | "mastered";
type DeckSort = "attention" | "updated" | "alpha" | "cards";
type DeckViewMode = "grid" | "list";

export function DeckDashboard({
  initialDecks,
  initialStats,
  authEnabled,
  sessionRole = "owner",
  canUseAi = true,
  initialAction,
}: DeckDashboardProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { preferences } = usePreferences();

  const [decks, setDecks] = useState<DeckSummary[]>(initialDecks);
  const [stats, setStats] = useState<StatsSummary>(initialStats);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DeckFilter>("all");
  const [sort, setSort] = useState<DeckSort>("attention");
  const [viewMode, setViewMode] = useState<DeckViewMode>("grid");
  const [refreshing, setRefreshing] = useState(false);

  const [deckModalOpen, setDeckModalOpen] = useState(initialAction === "new");
  const [editingDeck, setEditingDeck] = useState<DeckSummary | null>(null);
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState<DeckSummary | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [mixOpen, setMixOpen] = useState(initialAction === "mix");
  const [importOpen, setImportOpen] = useState(initialAction === "import");
  const [aiOpen, setAiOpen] = useState(canUseAi && initialAction === "ai");
  const [menuDeckId, setMenuDeckId] = useState<string | null>(null);
  const [expandedFolderDeckIds, setExpandedFolderDeckIds] = useState<
    Set<string>
  >(() => new Set());
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  function toggleFolderTreePreview(deckId: string) {
    setExpandedFolderDeckIds((prev) => {
      const next = new Set(prev);
      if (next.has(deckId)) next.delete(deckId);
      else next.add(deckId);
      return next;
    });
  }

  useEffect(() => {
    if (!menuDeckId) return;
    function onPointerDown(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        e.target instanceof Node &&
        !menuContainerRef.current.contains(e.target)
      ) {
        setMenuDeckId(null);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuDeckId(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuDeckId]);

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

  async function executeDeleteDeck() {
    if (!confirmDeleteDeck) return;
    const target = confirmDeleteDeck;
    setDeleting(true);
    try {
      const res = await fetch(`/api/decks/${target.id}`, { method: "DELETE" });
      if (res.ok) {
        setDecks((prev) => prev.filter((d) => d.id !== target.id));
        toast(`Deleted "${target.name}"`, "success");
        setConfirmDeleteDeck(null);
        void refreshAll();
      } else {
        toast("Failed to delete deck", "error");
      }
    } catch {
      toast("Network error while deleting deck", "error");
    } finally {
      setDeleting(false);
    }
  }

  const totalDue = useMemo(
    () => decks.reduce((sum, d) => sum + d.dueCount, 0),
    [decks]
  );

  const totalNew = useMemo(
    () => decks.reduce((sum, d) => sum + d.newCount, 0),
    [decks]
  );

  const totalCards = useMemo(
    () => decks.reduce((sum, d) => sum + d.totalCards, 0),
    [decks]
  );

  const dueDecks = useMemo(
    () => decks.filter((d) => d.dueCount > 0),
    [decks]
  );

  const reviewHref = useMemo(() => {
    if (dueDecks.length === 1) {
      return `/decks/${dueDecks[0].id}/study`;
    }
    if (dueDecks.length > 1) {
      const ids = dueDecks.map((d) => d.id).join(",");
      return `/study?decks=${ids}&mode=study&shuffle=0`;
    }
    return null;
  }, [dueDecks]);

  const filterCounts = useMemo(
    () => ({
      all: decks.length,
      due: decks.filter((d) => d.dueCount > 0).length,
      new: decks.filter((d) => d.newCount > 0).length,
      mastered: decks.filter(
        (d) => d.totalCards > 0 && d.masteredCount === d.totalCards
      ).length,
    }),
    [decks]
  );

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = decks.filter((d) => {
      if (filter === "due" && d.dueCount === 0) return false;
      if (filter === "new" && d.newCount === 0) return false;
      if (
        filter === "mastered" &&
        !(d.totalCards > 0 && d.masteredCount === d.totalCards)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sort === "attention") {
        if (b.dueCount !== a.dueCount) return b.dueCount - a.dueCount;
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sort === "alpha") {
        return a.name.localeCompare(b.name);
      }
      if (sort === "cards") {
        return b.totalCards - a.totalCards;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [decks, filter, search, sort]);

  const dailyGoalPct = Math.min(
    100,
    Math.round(
      (stats.reviewedToday / Math.max(1, preferences.dailyGoal)) * 100
    )
  );

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      }).format(new Date()),
    []
  );

  return (
    <AppShell
      decks={decks}
      streakDays={stats.streakDays}
      reviewedToday={stats.reviewedToday}
      authEnabled={authEnabled}
      sessionRole={sessionRole}
      canUseAi={canUseAi}
      onNewDeck={() => {
        setEditingDeck(null);
        setDeckModalOpen(true);
      }}
      onOpenMix={() => setMixOpen(true)}
      onOpenImport={() => setImportOpen(true)}
      onOpenAi={canUseAi ? () => setAiOpen(true) : undefined}
    >
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {/* Welcome & Primary Review Callout */}
        <section className="flex flex-col justify-between gap-5 border-b border-border pb-7 lg:flex-row lg:items-end">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-tertiary">
              <span>{todayLabel}</span>
              <span>·</span>
              <span>FSRS Workspace</span>
              {refreshing && (
                <span className="inline-flex items-center gap-1 text-accent">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
            </div>

            <h1 className="font-serif text-4xl tracking-tight text-ink sm:text-[44px] sm:leading-[1.08]">
              {totalDue > 0 ? (
                <>
                  <span className="italic text-accent">{totalDue}</span> card
                  {totalDue === 1 ? "" : "s"} due for review.
                </>
              ) : decks.length > 0 ? (
                <>
                  All caught up{" "}
                  <span className="italic text-emerald-500 dark:text-emerald-400">
                    for today.
                  </span>
                </>
              ) : (
                <>
                  Build a focused{" "}
                  <span className="italic text-accent">study library.</span>
                </>
              )}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-ink-secondary">
              {totalDue > 0
                ? `${dueDecks.length} deck${dueDecks.length === 1 ? "" : "s"} waiting · ${totalNew} new card${totalNew === 1 ? "" : "s"} across ${totalCards} total cards.`
                : decks.length > 0
                  ? `You completed ${stats.reviewedToday} review${stats.reviewedToday === 1 ? "" : "s"} today. Mix decks to cram or import an Anki deck.`
                  : canUseAi
                    ? "Create a deck, drop in an official Anki .apkg package, or generate flashcards from notes and PDFs with Gemini."
                    : "Create a deck or import an official Anki .apkg, .txt, .tsv, .csv, or .json deck."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {reviewHref ? (
              <Link
                href={reviewHref}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent-strong px-4 text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-92"
              >
                <BookOpen className="h-4 w-4" />
                <span>Start Reviewing ({totalDue})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : decks.some((d) => d.totalCards > 0) ? (
              <Button
                variant="primary"
                size="lg"
                leftIcon={<Shuffle className="h-4 w-4" />}
                onClick={() => setMixOpen(true)}
              >
                Mix &amp; Cram Decks
              </Button>
            ) : (
              <Button
                variant="accent"
                size="lg"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setEditingDeck(null);
                  setDeckModalOpen(true);
                }}
              >
                Create First Deck
              </Button>
            )}

            {canUseAi ? (
              <Button
                variant="secondary"
                size="lg"
                leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
                onClick={() => setAiOpen(true)}
              >
                AI Studio
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                leftIcon={<Download className="h-3.5 w-3.5 text-ink-secondary" />}
                onClick={() => setImportOpen(true)}
              >
                Import Deck
              </Button>
            )}

            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingDeck(null);
                setDeckModalOpen(true);
              }}
            >
              New Deck
            </Button>
          </div>
        </section>

        {/* Focused Overview Strip */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Card 1: Daily Goal */}
          <div className="card-surface-highlight flex flex-col justify-between rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-tertiary">
                <Target className="h-3.5 w-3.5 text-accent" />
                Today&apos;s Goal
              </span>
              <Link
                href="/settings"
                className="font-mono text-[11px] text-ink-tertiary transition-colors hover:text-ink"
              >
                Edit
              </Link>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <div className="font-serif text-3xl tracking-tight text-ink tabular-nums">
                {stats.reviewedToday}
                <span className="ml-1 font-sans text-sm font-normal text-ink-tertiary">
                  / {preferences.dailyGoal} reviews
                </span>
              </div>
              {stats.reviewedToday >= preferences.dailyGoal && (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Goal met
                </Badge>
              )}
            </div>

            <div className="mt-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-300"
                  style={{ width: `${dailyGoalPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-ink-tertiary tabular-nums">
                <span>{totalDue} due now</span>
                <span>{totalNew} new queued</span>
              </div>
            </div>
          </div>

          {/* Card 2: Streak & Retention */}
          <div className="card-surface-highlight flex flex-col justify-between rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-tertiary">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                Study Rhythm
              </span>
              <span className="font-mono text-[11px] text-ink-tertiary">
                7d window
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <div className="font-serif text-3xl tracking-tight text-ink tabular-nums">
                  {stats.streakDays}d
                </div>
                <div className="text-xs text-ink-secondary">Active streak</div>
              </div>
              <div className="border-l border-border pl-3">
                <div className="font-serif text-3xl tracking-tight text-ink tabular-nums">
                  {stats.retentionRate7d !== null
                    ? `${stats.retentionRate7d}%`
                    : "—"}
                </div>
                <div className="text-xs text-ink-secondary">
                  {stats.retentionRate7d !== null
                    ? "7-day recall"
                    : "No recent logs"}
                </div>
              </div>
            </div>

            <div className="mt-3 font-mono text-[11px] text-ink-tertiary tabular-nums">
              {decks.length} deck{decks.length === 1 ? "" : "s"} · {totalCards}{" "}
              total cards
            </div>
          </div>

          {/* Card 3: 12-week Activity Heatmap */}
          <div className="card-surface-highlight flex flex-col justify-between rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-ink-tertiary">
                12-Week Activity
              </span>
              <div className="flex items-center gap-1 text-[10px] text-ink-tertiary">
                <span>Less</span>
                <span className="h-2 w-2 rounded-[2px] bg-surface-elevated" />
                <span className="h-2 w-2 rounded-[2px] bg-accent/35" />
                <span className="h-2 w-2 rounded-[2px] bg-accent/65" />
                <span className="h-2 w-2 rounded-[2px] bg-accent" />
                <span>More</span>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto pb-0.5">
              <div
                className="grid w-max grid-flow-col grid-rows-7 gap-1"
                title="Last 12 weeks review activity"
              >
                {stats.heatmap.map((cell) => {
                  const level =
                    cell.count === 0
                      ? "bg-surface-elevated"
                      : cell.count < 5
                        ? "bg-accent/35"
                        : cell.count < 15
                          ? "bg-accent/65"
                          : "bg-accent";
                  return (
                    <div
                      key={cell.date}
                      title={`${cell.date}: ${cell.count} review${cell.count === 1 ? "" : "s"}`}
                      className={clsx("h-2.5 w-2.5 rounded-[3px]", level)}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Deck Library Section */}
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            {/* Search & Filters */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter decks..."
                  className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-8 text-xs text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent"
                />
              </div>

              <div className="inline-flex w-fit rounded-lg border border-border bg-surface p-0.5">
                {(
                  [
                    { id: "all", label: "All", count: filterCounts.all },
                    { id: "due", label: "Due", count: filterCounts.due },
                    { id: "new", label: "New", count: filterCounts.new },
                    {
                      id: "mastered",
                      label: "Mastered",
                      count: filterCounts.mastered,
                    },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={clsx(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                      filter === pill.id
                        ? "bg-surface-elevated text-ink shadow-2xs"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <span>{pill.label}</span>
                    <span className="font-mono text-[10px] text-ink-tertiary tabular-nums">
                      {pill.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Sort, View Mode & Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={sort}
                onChange={(e) => setSort(e.target.value as DeckSort)}
                className="h-9"
                aria-label="Sort decks"
              >
                <option value="attention">Sort: Needs attention</option>
                <option value="updated">Sort: Recently updated</option>
                <option value="alpha">Sort: Alphabetical</option>
                <option value="cards">Sort: Most cards</option>
              </Select>

              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  className={clsx(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                    viewMode === "grid"
                      ? "bg-surface-elevated text-ink"
                      : "text-ink-tertiary hover:text-ink"
                  )}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={clsx(
                    "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                    viewMode === "list"
                      ? "bg-surface-elevated text-ink"
                      : "text-ink-tertiary hover:text-ink"
                  )}
                  aria-label="List view"
                  title="List view"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {filteredDecks.length === 0 ? (
            decks.length === 0 ? (
              <EmptyState
                icon={<Layers className="h-5 w-5" />}
                title="Create your first deck"
                description={
                  canUseAi
                    ? "Start a deck manually, drop an official Anki .apkg shared deck, or turn lecture notes and PDFs into flashcards with Gemini."
                    : "Start a deck manually or drop an official Anki .apkg, .txt, .tsv, .csv, or .json deck."
                }
                actions={
                  <>
                    <Button
                      variant="accent"
                      size="md"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setEditingDeck(null);
                        setDeckModalOpen(true);
                      }}
                    >
                      New Deck
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      onClick={() => setImportOpen(true)}
                    >
                      Import .apkg / Text
                    </Button>
                    {canUseAi && (
                      <Button
                        variant="secondary"
                        size="md"
                        leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
                        onClick={() => setAiOpen(true)}
                      >
                        Generate with AI
                      </Button>
                    )}
                  </>
                }
              />
            ) : (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No matching decks"
                description="No decks match your current search or filter."
                actions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setFilter("all");
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            )
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredDecks.map((deck) => {
                const accent = ACCENT_META[deck.accent];
                const total = Math.max(1, deck.totalCards);
                const masteredPct = Math.round(
                  (deck.masteredCount / total) * 100
                );
                const learningPct = Math.round(
                  (deck.learningCount / total) * 100
                );
                const isMenuOpen = menuDeckId === deck.id;

                return (
                  <article
                    key={deck.id}
                    className="group relative flex flex-col justify-between rounded-xl border border-border bg-surface p-5 transition-all duration-150 hover:border-border-strong hover:bg-surface/95"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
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
                          <h2 className="truncate font-serif text-xl tracking-tight text-ink transition-colors group-hover:text-accent sm:text-[22px]">
                            {deck.name}
                          </h2>
                        </Link>

                        <div
                          ref={isMenuOpen ? menuContainerRef : undefined}
                          className="relative flex shrink-0 items-center gap-1.5"
                        >
                          {deck.dueCount > 0 ? (
                            <span
                              className={clsx(
                                "shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums",
                                accent.softBg,
                                accent.text
                              )}
                            >
                              {deck.dueCount} due
                            </span>
                          ) : deck.totalCards > 0 ? (
                            <Badge variant="neutral">Caught up</Badge>
                          ) : null}

                          <button
                            type="button"
                            onClick={() =>
                              setMenuDeckId((cur) =>
                                cur === deck.id ? null : deck.id
                              )
                            }
                            className="shrink-0 rounded-md p-1 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
                            aria-label="Deck options"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>

                          {isMenuOpen && (
                            <div className="animate-page-enter absolute top-8 right-0 z-20 w-44 rounded-lg border border-border-strong bg-surface-elevated p-1 shadow-xl">
                              <Link
                                href={`/decks/${deck.id}/study`}
                                onClick={() => setMenuDeckId(null)}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                              >
                                <BookOpen className="h-3.5 w-3.5 text-accent" />
                                Study Due ({deck.dueCount})
                              </Link>
                              <Link
                                href={`/decks/${deck.id}/study?mode=cram`}
                                onClick={() => setMenuDeckId(null)}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                              >
                                <Layers className="h-3.5 w-3.5 text-ink-secondary" />
                                Cram All Cards
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuDeckId(null);
                                  setEditingDeck(deck);
                                  setDeckModalOpen(true);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                              >
                                <Pencil className="h-3.5 w-3.5 text-ink-secondary" />
                                Edit Deck
                              </button>
                              <div className="my-1 border-t border-border" />
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuDeckId(null);
                                  setConfirmDeleteDeck(deck);
                                }}
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Deck
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="mt-2 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-ink-secondary">
                        {deck.description || "Front & back flashcard deck."}
                      </p>

                      {deck.folders && deck.folders.length > 0 && (
                        <div className="mt-2.5">
                          <button
                            type="button"
                            onClick={() => toggleFolderTreePreview(deck.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-bg px-2 py-1 font-mono text-[10px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                          >
                            {expandedFolderDeckIds.has(deck.id) ? (
                              <ChevronDown className="h-3 w-3 text-accent" />
                            ) : (
                              <ChevronRight className="h-3 w-3 text-accent" />
                            )}
                            <FolderTreeIcon className="h-3 w-3 text-ink-tertiary" />
                            <span>
                              {deck.folders.length}{" "}
                              {deck.folders.length === 1 ? "folder" : "folders"}
                            </span>
                          </button>

                          {expandedFolderDeckIds.has(deck.id) && (
                            <div className="mt-2">
                              <FolderTree
                                deckId={deck.id}
                                folders={deck.folders}
                                mode="dashboard"
                                compact
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 space-y-3">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[11px] text-ink-tertiary tabular-nums">
                          <span className="whitespace-nowrap">
                            {deck.totalCards} card
                            {deck.totalCards === 1 ? "" : "s"}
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

                      <div className="flex items-center gap-2 pt-0.5">
                        <Link
                          href={
                            deck.dueCount > 0
                              ? `/decks/${deck.id}/study`
                              : `/decks/${deck.id}/study?mode=cram`
                          }
                          className={clsx(
                            "inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-opacity hover:opacity-90",
                            deck.totalCards === 0
                              ? "pointer-events-none border border-border bg-bg text-ink-tertiary opacity-45"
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
                          className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-bg px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Open</span>
                          <ArrowUpRight className="h-3 w-3 opacity-60" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {filteredDecks.map((deck) => {
                const accent = ACCENT_META[deck.accent];
                const isMenuOpen = menuDeckId === deck.id;
                const isTreeOpen = expandedFolderDeckIds.has(deck.id);
                return (
                  <div key={deck.id}>
                    <div className="flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-elevated/45 sm:flex-row sm:items-center">
                      <Link
                        href={`/decks/${deck.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <span
                          className={clsx(
                            "h-2.5 w-2.5 shrink-0 rounded-full",
                            accent.dot
                          )}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-serif text-lg tracking-tight text-ink hover:text-accent">
                              {deck.name}
                            </span>
                            {deck.dueCount > 0 && (
                              <span
                                className={clsx(
                                  "shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums",
                                  accent.softBg,
                                  accent.text
                                )}
                              >
                                {deck.dueCount} due
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-secondary">
                            {deck.description || "Front & back flashcard deck."}
                          </p>
                        </div>
                      </Link>

                      <div
                        ref={isMenuOpen ? menuContainerRef : undefined}
                        className="relative flex shrink-0 items-center justify-between gap-2 sm:justify-end"
                      >
                        {deck.folders && deck.folders.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleFolderTreePreview(deck.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-bg px-2 py-1 font-mono text-[10px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                          >
                            {isTreeOpen ? (
                              <ChevronDown className="h-3 w-3 text-accent" />
                            ) : (
                              <ChevronRight className="h-3 w-3 text-accent" />
                            )}
                            <span>{deck.folders.length} folders</span>
                          </button>
                        )}
                        <span className="font-mono text-[11px] text-ink-tertiary tabular-nums">
                          {deck.totalCards} cards · {deck.masteredCount} mastered
                        </span>

                        <div className="flex items-center gap-1.5">
                          <Link
                            href={
                              deck.dueCount > 0
                                ? `/decks/${deck.id}/study`
                                : `/decks/${deck.id}/study?mode=cram`
                            }
                            className={clsx(
                              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium",
                              deck.totalCards === 0
                                ? "pointer-events-none border border-border bg-bg text-ink-tertiary opacity-45"
                                : deck.dueCount > 0
                                  ? "bg-ink text-bg"
                                  : "border border-border bg-bg text-ink hover:border-border-strong"
                            )}
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            {deck.dueCount > 0 ? "Study" : "Cram"}
                          </Link>

                          <button
                            type="button"
                            onClick={() =>
                              setMenuDeckId((cur) =>
                                cur === deck.id ? null : deck.id
                              )
                            }
                            className="rounded-lg p-1.5 text-ink-tertiary transition-colors hover:bg-surface-hover hover:text-ink"
                            aria-label="Deck options"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>

                        {isMenuOpen && (
                          <div className="animate-page-enter absolute top-9 right-0 z-20 w-40 rounded-lg border border-border-strong bg-surface-elevated p-1 shadow-xl">
                            <button
                              type="button"
                              onClick={() => {
                                setMenuDeckId(null);
                                setEditingDeck(deck);
                                setDeckModalOpen(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface-hover"
                            >
                              <Pencil className="h-3.5 w-3.5 text-ink-secondary" />
                              Edit Deck
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuDeckId(null);
                                setConfirmDeleteDeck(deck);
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Deck
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {isTreeOpen && deck.folders && deck.folders.length > 0 && (
                      <div className="border-t border-border bg-bg/40 px-4 py-3">
                        <FolderTree
                          deckId={deck.id}
                          folders={deck.folders}
                          mode="dashboard"
                          compact
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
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

      {canUseAi && (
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
      )}

      <MixDecksModal
        open={mixOpen}
        decks={decks}
        onClose={() => setMixOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteDeck)}
        onClose={() => setConfirmDeleteDeck(null)}
        onConfirm={executeDeleteDeck}
        loading={deleting}
        tone="danger"
        title="Delete Deck"
        confirmLabel="Delete Deck"
        description={
          confirmDeleteDeck
            ? `Permanently delete "${confirmDeleteDeck.name}" and all ${confirmDeleteDeck.totalCards} card${confirmDeleteDeck.totalCards === 1 ? "" : "s"} inside it? Review history for this deck will also be removed.`
            : ""
        }
      />
    </AppShell>
  );
}

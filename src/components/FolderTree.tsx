"use client";

import { clsx } from "clsx";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { DeckFolderNode } from "@/lib/types";

interface FolderTreeProps {
  deckId: string;
  folders: DeckFolderNode[];
  mode?: "dashboard" | "detail";
  activeSubdeck?: string | null;
  onSelectSubdeck?: (path: string | null) => void;
  defaultExpandAll?: boolean;
  compact?: boolean;
}

function collectParentPaths(nodes: DeckFolderNode[]): string[] {
  const paths: string[] = [];
  for (const n of nodes) {
    if (n.children.length > 0) {
      paths.push(n.path);
      paths.push(...collectParentPaths(n.children));
    }
  }
  return paths;
}

function getAncestorPaths(subdeckPath: string | null | undefined): string[] {
  if (!subdeckPath) return [];
  const parts = subdeckPath
    .split("::")
    .map((p) => p.trim())
    .filter(Boolean);
  const ancestors: string[] = [];
  for (let i = 0; i < parts.length - 1; i++) {
    ancestors.push(parts.slice(0, i + 1).join("::"));
  }
  return ancestors;
}

function filterTree(
  nodes: DeckFolderNode[],
  query: string
): DeckFolderNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;

  const out: DeckFolderNode[] = [];
  for (const node of nodes) {
    const selfMatches = node.name.toLowerCase().includes(q);
    if (selfMatches) {
      out.push(node);
      continue;
    }
    const matchingChildren = filterTree(node.children, q);
    if (matchingChildren.length > 0) {
      out.push({
        ...node,
        children: matchingChildren,
      });
    }
  }
  return out;
}

export function FolderTree({
  deckId,
  folders,
  mode = "detail",
  activeSubdeck = null,
  onSelectSubdeck,
  defaultExpandAll = false,
  compact = false,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const initial = new Set<string>(getAncestorPaths(activeSubdeck));
    if (defaultExpandAll) {
      for (const p of collectParentPaths(folders)) {
        initial.add(p);
      }
    }
    return initial;
  });

  const [folderQuery, setFolderQuery] = useState("");
  const allParentPaths = useMemo(() => collectParentPaths(folders), [folders]);

  const visibleFolders = useMemo(
    () => filterTree(folders, folderQuery),
    [folders, folderQuery]
  );

  const isSearching = folderQuery.trim().length > 0;
  const searchExpandedPaths = useMemo(() => {
    if (!isSearching) return null;
    return new Set(collectParentPaths(visibleFolders));
  }, [isSearching, visibleFolders]);

  if (folders.length === 0) return null;

  function togglePath(path: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function handleExpandAll() {
    setExpanded(new Set(allParentPaths));
  }

  function handleCollapseAll() {
    setExpanded(new Set());
  }

  function renderNode(node: DeckFolderNode, depth: number) {
    const hasChildren = node.children.length > 0;
    const isExpanded = searchExpandedPaths
      ? searchExpandedPaths.has(node.path)
      : expanded.has(node.path);
    const isActive = Boolean(activeSubdeck && activeSubdeck === node.path);
    const encodedSubdeck = encodeURIComponent(node.path);
    const studyDueCount = node.newCount + node.dueCount;

    return (
      <div key={node.path}>
        <div
          className={clsx(
            "group grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-border/60 transition-colors last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]",
            compact ? "px-3 py-1.5" : "px-3 py-2 sm:px-3.5",
            isActive
              ? "bg-accent/10 text-ink"
              : "hover:bg-surface-hover/70 text-ink"
          )}
        >
          {/* Folder column */}
          <div
            className="flex min-w-0 items-center gap-1.5 pl-[calc(var(--tree-depth)*10px)] sm:pl-[calc(var(--tree-depth)*18px)]"
            style={
              { "--tree-depth": depth } as React.CSSProperties
            }
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePath(node.path);
                }}
                className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-ink-tertiary transition-colors hover:bg-surface-elevated hover:text-ink"
                aria-label={
                  isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`
                }
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <span className="inline-block h-4 w-4 shrink-0 sm:h-5 sm:w-5" />
            )}

            {mode === "detail" && onSelectSubdeck ? (
              <button
                type="button"
                onClick={() => onSelectSubdeck(isActive ? null : node.path)}
                className={clsx(
                  "flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left transition-colors sm:gap-2",
                  isActive
                    ? "font-medium text-accent"
                    : "text-ink hover:text-accent"
                )}
                title={`${node.path} (${node.totalCards} cards)`}
              >
                {hasChildren && isExpanded ? (
                  <FolderOpen
                    className={clsx(
                      "h-3.5 w-3.5 shrink-0",
                      isActive ? "text-accent" : "text-ink-tertiary"
                    )}
                  />
                ) : (
                  <Folder
                    className={clsx(
                      "h-3.5 w-3.5 shrink-0",
                      isActive ? "text-accent" : "text-ink-tertiary"
                    )}
                  />
                )}
                <span className="truncate text-sm sm:text-[13px]">{node.name}</span>
                <span className="hidden shrink-0 font-mono text-[10px] text-ink-tertiary tabular-nums sm:inline">
                  {node.totalCards}
                </span>
              </button>
            ) : (
              <Link
                href={`/decks/${deckId}?subdeck=${encodedSubdeck}`}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-ink transition-colors hover:text-accent sm:gap-2"
                title={`${node.path} (${node.totalCards} cards)`}
              >
                {hasChildren && isExpanded ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" />
                )}
                <span className="truncate text-sm sm:text-[13px]">{node.name}</span>
                <span className="hidden shrink-0 font-mono text-[10px] text-ink-tertiary tabular-nums sm:inline">
                  {node.totalCards}
                </span>
              </Link>
            )}
          </div>

          {/* Mobile single Count column */}
          <span className="w-12 text-right font-mono text-[11px] text-ink-secondary tabular-nums sm:hidden">
            {node.totalCards}
          </span>

          {/* Desktop New / Learn / Due columns */}
          <span
            className={clsx(
              "hidden w-12 text-right font-mono text-[11px] tabular-nums sm:block",
              node.newCount > 0
                ? "font-medium text-sky-600 dark:text-sky-400"
                : "text-ink-tertiary/60"
            )}
          >
            {node.newCount}
          </span>

          <span
            className={clsx(
              "hidden w-12 text-right font-mono text-[11px] tabular-nums sm:block",
              node.learningCount > 0
                ? "font-medium text-amber-600 dark:text-amber-400"
                : "text-ink-tertiary/60"
            )}
          >
            {node.learningCount}
          </span>

          <span
            className={clsx(
              "hidden w-12 text-right font-mono text-[11px] tabular-nums sm:block",
              node.dueCount > 0
                ? "font-medium text-emerald-600 dark:text-emerald-400"
                : "text-ink-tertiary/60"
            )}
          >
            {node.dueCount}
          </span>

          {/* Actions column */}
          <div className="flex shrink-0 items-center justify-end gap-1 sm:w-[104px]">
            <Link
              href={`/decks/${deckId}/study?subdeck=${encodedSubdeck}`}
              className={clsx(
                "inline-flex h-7 items-center gap-1 rounded-md px-2.5 font-mono text-[10px] font-medium transition-colors sm:h-6 sm:px-2",
                studyDueCount > 0
                  ? "bg-accent/15 text-accent hover:bg-accent/25"
                  : "border border-border bg-bg text-ink-secondary hover:border-border-strong hover:text-ink"
              )}
              title={`Study ${node.name}`}
            >
              <BookOpen className="h-3 w-3 shrink-0" />
              <span>Study</span>
            </Link>
            <Link
              href={`/decks/${deckId}/study?mode=cram&subdeck=${encodedSubdeck}`}
              className="hidden h-6 w-6 items-center justify-center rounded-md border border-border bg-bg text-ink-secondary transition-colors hover:border-border-strong hover:text-ink sm:inline-flex"
              title={`Cram all ${node.totalCards} cards in ${node.name}`}
              aria-label={`Cram ${node.name}`}
            >
              <Layers className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      {/* Toolbar when tree has search or hierarchy controls */}
      {(folders.length > 8 || allParentPaths.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-bg/50 px-3.5 py-2">
          {folders.length > 8 ? (
            <div className="relative min-w-[180px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-tertiary" />
              <input
                type="text"
                value={folderQuery}
                onChange={(e) => setFolderQuery(e.target.value)}
                placeholder="Filter folders..."
                aria-label="Filter folders"
                className="h-7 w-full rounded-md border border-border bg-surface pr-7 pl-8 text-xs text-ink placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
              {folderQuery && (
                <button
                  type="button"
                  onClick={() => setFolderQuery("")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-ink-tertiary hover:text-ink"
                  aria-label="Clear folder filter"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
              Sub-decks ({folders.length})
            </span>
          )}

          {allParentPaths.length > 0 && !isSearching && (
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
              <button
                type="button"
                onClick={handleExpandAll}
                className="cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-surface-hover hover:text-ink"
              >
                Expand all
              </button>
              <span className="text-border-strong">/</span>
              <button
                type="button"
                onClick={handleCollapseAll}
                className="cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-surface-hover hover:text-ink"
              >
                Collapse
              </button>
            </div>
          )}
        </div>
      )}

      {/* Table Header */}
      <div
        className={clsx(
          "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-border bg-bg/35 font-mono text-[10px] uppercase tracking-wider text-ink-tertiary sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]",
          compact ? "px-3 py-1.5" : "px-3 py-2 sm:px-3.5"
        )}
      >
        <span>Folder</span>
        <span className="w-12 text-right sm:hidden">Cards</span>
        <span className="hidden w-12 text-right sm:block">New</span>
        <span className="hidden w-12 text-right sm:block">Learn</span>
        <span className="hidden w-12 text-right sm:block">Due</span>
        <span className="w-[68px] text-right sm:w-[104px]">Study</span>
      </div>

      {/* Rows */}
      <div
        data-lenis-prevent
        className={clsx(
          "overflow-y-auto overscroll-contain",
          compact ? "max-h-72" : "max-h-[420px]"
        )}
      >
        {visibleFolders.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-ink-tertiary">
            No folders matching &ldquo;{folderQuery}&rdquo;
          </div>
        ) : (
          visibleFolders.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  );
}

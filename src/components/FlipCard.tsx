"use client";

import { clsx } from "clsx";
import { RotateCw } from "lucide-react";
import { CardRenderer, type CardTextSize } from "@/components/CardRenderer";
import { ACCENT_META } from "@/lib/accents";
import type { DeckAccent } from "@/lib/types";

interface FlipCardProps {
  front: string;
  back: string;
  tags: string[];
  flipped: boolean;
  textSize?: CardTextSize;
  showQuestionRecap?: boolean;
  showShortcutHints?: boolean;
  reduceFlipMotion?: boolean;
  cardStateLabel?: string;
  sourceDeck?: { name: string; accent: DeckAccent };
  onFlip: () => void;
}

export function FlipCard({
  front,
  back,
  tags,
  flipped,
  textSize = "md",
  showQuestionRecap = true,
  showShortcutHints = true,
  reduceFlipMotion = false,
  cardStateLabel,
  sourceDeck,
  onFlip,
}: FlipCardProps) {
  const sourceAccent = sourceDeck ? ACCENT_META[sourceDeck.accent] : null;

  const frontSizeClass =
    textSize === "sm"
      ? "text-base sm:text-lg"
      : textSize === "lg"
        ? "text-2xl sm:text-[28px]"
        : "text-xl sm:text-2xl";

  const backSizeClass =
    textSize === "sm"
      ? "text-sm sm:text-[15px]"
      : textSize === "lg"
        ? "text-base sm:text-lg"
        : "text-[15px] sm:text-base";

  const cleanRecap = front
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "[diagram]")
    .replace(
      /\{\{(?:c\d+::)?([\s\S]+?)(?:::([\s\S]+?))?\}\}/g,
      (_m, ans: string) => `[${ans.trim()}]`
    )
    .replace(/[#*`$\n]+/g, " ")
    .trim();

  function handleCardClick(e: React.MouseEvent<HTMLDivElement>) {
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    const target = e.target;
    if (target instanceof Element && target.closest("a, button, img")) {
      return;
    }
    onFlip();
  }

  const faceContainerHeight =
    "relative h-[calc(100dvh-14.5rem)] min-h-[340px] max-h-[560px] w-full sm:h-[490px]";

  return (
    <div
      className="perspective-stage mx-auto w-full max-w-[740px] cursor-pointer select-text"
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      aria-label={
        flipped
          ? "Showing answer. Click to view front."
          : "Showing question. Click to reveal answer."
      }
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onFlip();
        }
      }}
    >
      <div
        className={clsx(
          faceContainerHeight,
          !reduceFlipMotion && "flip-card-inner",
          !reduceFlipMotion && flipped && "is-flipped"
        )}
      >
        {/* Front Face (Question) */}
        <div
          className={clsx(
            "card-surface-highlight absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-border bg-surface p-5 sm:p-8",
            reduceFlipMotion
              ? clsx(
                  "transition-opacity duration-200",
                  flipped ? "pointer-events-none opacity-0" : "opacity-100"
                )
              : clsx(
                  "backface-hidden front-face",
                  flipped && "pointer-events-none"
                )
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/70 pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink-tertiary">
                Question
              </span>
              {sourceDeck && sourceAccent && (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                  <span
                    className={clsx(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      sourceAccent.dot
                    )}
                  />
                  <span className="max-w-[140px] truncate whitespace-nowrap sm:max-w-[200px]">
                    {sourceDeck.name}
                  </span>
                </span>
              )}
            </div>

            {tags.length > 0 && (
              <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                {tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="whitespace-nowrap rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div
            data-lenis-prevent
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4"
          >
            <div className="flex min-h-full flex-col justify-center">
              <div className="mx-auto w-full max-w-xl text-center">
                <CardRenderer
                  content={front}
                  side="front"
                  size={textSize}
                  className={frontSizeClass}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 pt-2 text-[11px] text-ink-tertiary">
            <span className="font-mono">
              {cardStateLabel ?? "Recall"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <RotateCw className="h-3 w-3" />
              <span>
                {showShortcutHints
                  ? "Tap card or press Space to reveal"
                  : "Tap card to reveal"}
              </span>
            </span>
          </div>
        </div>

        {/* Back Face (Answer) */}
        <div
          className={clsx(
            "card-surface-highlight absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-border-strong border-t-2 border-t-accent bg-surface p-5 sm:p-8",
            reduceFlipMotion
              ? clsx(
                  "transition-opacity duration-200",
                  !flipped ? "pointer-events-none opacity-0" : "opacity-100"
                )
              : clsx(
                  "backface-hidden rotate-y-180",
                  !flipped && "pointer-events-none"
                )
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-accent">
                Answer
              </span>
              {sourceDeck && sourceAccent && (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                  <span
                    className={clsx(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      sourceAccent.dot
                    )}
                  />
                  <span className="max-w-[140px] truncate whitespace-nowrap sm:max-w-[200px]">
                    {sourceDeck.name}
                  </span>
                </span>
              )}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-mono text-[11px] text-ink-tertiary">
              <RotateCw className="h-3 w-3" />
              <span>Question side</span>
            </span>
          </div>

          {showQuestionRecap && cleanRecap && (
            <div className="mt-3 shrink-0 rounded-lg border border-border/80 bg-bg/70 px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-tertiary">
                Prompt ·{" "}
              </span>
              <span className="line-clamp-2 text-xs text-ink-secondary">
                {cleanRecap}
              </span>
            </div>
          )}

          <div
            data-lenis-prevent
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4"
          >
            <div className="flex min-h-full flex-col justify-center">
              <div className="mx-auto w-full max-w-xl">
                <CardRenderer
                  content={back}
                  side="back"
                  size={textSize}
                  className={backSizeClass}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border pt-3 text-[11px] text-ink-tertiary">
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              {tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="shrink-0 whitespace-nowrap rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                >
                  #{tag}
                </span>
              ))}
            </div>
            <span className="shrink-0 font-mono">
              {cardStateLabel ? `FSRS · ${cardStateLabel}` : "FSRS"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

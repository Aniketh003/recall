"use client";

import { RotateCw } from "lucide-react";
import { CardRenderer, type CardTextSize } from "@/components/CardRenderer";
import { ACCENT_META } from "@/lib/accents";
import type { DeckAccent } from "@/lib/types";
import { clsx } from "clsx";

interface FlipCardProps {
  front: string;
  back: string;
  tags: string[];
  flipped: boolean;
  textSize?: CardTextSize;
  sourceDeck?: { name: string; accent: DeckAccent };
  onFlip: () => void;
}

export function FlipCard({
  front,
  back,
  tags,
  flipped,
  textSize = "md",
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

  function handleCardClick(e: React.MouseEvent<HTMLDivElement>) {
    const selection = window.getSelection()?.toString();
    if (selection && selection.trim().length > 0) return;

    const target = e.target;
    if (target instanceof Element && target.closest("a, button, img")) {
      return;
    }
    onFlip();
  }

  return (
    <div
      className="perspective-stage w-full cursor-pointer select-text"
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
          "flip-card-inner relative h-[calc(100dvh-13.5rem)] min-h-[340px] max-h-[600px] w-full sm:h-[460px]",
          flipped && "is-flipped"
        )}
      >
        {/* Front Face */}
        <div
          className={clsx(
            "backface-hidden front-face absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-border bg-surface p-5 shadow-xl sm:p-8",
            flipped && "pointer-events-none"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-tertiary">
                Front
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
                {tags.slice(0, 2).map((tag) => (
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
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-3 sm:py-4"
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

          <div className="flex shrink-0 items-center justify-center gap-1.5 pt-2 text-xs text-ink-tertiary">
            <RotateCw className="h-3 w-3" />
            <span>Tap card or press Space to flip</span>
          </div>
        </div>

        {/* Back Face */}
        <div
          className={clsx(
            "backface-hidden rotate-y-180 absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-border-strong bg-surface p-5 shadow-xl sm:p-8",
            !flipped && "pointer-events-none"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.18em] text-accent">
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
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-ink-tertiary">
              Tap to flip back
            </span>
          </div>

          <div
            data-lenis-prevent
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-3 sm:py-4"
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
            <span className="min-w-0 truncate">
              Q: {front.replace(/!\[[^\]]*\]\([^)]+\)/g, "[diagram]").replace(/[#*`$\n]+/g, " ").trim()}
            </span>
            <span className="shrink-0 font-mono">FSRS</span>
          </div>
        </div>
      </div>
    </div>
  );
}

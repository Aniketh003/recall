"use client";

import { RotateCw } from "lucide-react";
import { CardRenderer } from "@/components/CardRenderer";
import { ACCENT_META } from "@/lib/accents";
import type { DeckAccent } from "@/lib/types";
import { clsx } from "clsx";

interface FlipCardProps {
  front: string;
  back: string;
  tags: string[];
  flipped: boolean;
  sourceDeck?: { name: string; accent: DeckAccent };
  onFlip: () => void;
}

export function FlipCard({
  front,
  back,
  tags,
  flipped,
  sourceDeck,
  onFlip,
}: FlipCardProps) {
  const sourceAccent = sourceDeck ? ACCENT_META[sourceDeck.accent] : null;

  return (
    <div
      className="perspective-stage w-full cursor-pointer select-text"
      onClick={onFlip}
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
          "flip-card-inner relative min-h-[340px] w-full sm:min-h-[410px]",
          flipped && "is-flipped"
        )}
      >
        {/* Front Face */}
        <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-3xl border border-border bg-surface p-6 shadow-xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-tertiary">
                Front
              </span>
              {sourceDeck && sourceAccent && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                  <span
                    className={clsx("h-1.5 w-1.5 rounded-full", sourceAccent.dot)}
                  />
                  <span className="max-w-[160px] truncate">
                    {sourceDeck.name}
                  </span>
                </span>
              )}
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="my-auto max-h-[260px] overflow-y-auto py-4 sm:max-h-[310px]">
            <div className="mx-auto max-w-xl text-center">
              <CardRenderer content={front} className="text-lg sm:text-xl" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-xs text-ink-tertiary">
            <RotateCw className="h-3 w-3" />
            <span>Tap card or press Space to flip</span>
          </div>
        </div>

        {/* Back Face */}
        <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-3xl border border-border-strong bg-surface p-6 shadow-xl sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent">
                Answer
              </span>
              {sourceDeck && sourceAccent && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                  <span
                    className={clsx("h-1.5 w-1.5 rounded-full", sourceAccent.dot)}
                  />
                  <span className="max-w-[160px] truncate">
                    {sourceDeck.name}
                  </span>
                </span>
              )}
            </div>
            <span className="truncate font-mono text-[11px] text-ink-tertiary">
              Tap to flip back
            </span>
          </div>

          <div className="my-auto max-h-[270px] overflow-y-auto py-4 sm:max-h-[320px]">
            <div className="mx-auto max-w-xl">
              <CardRenderer content={back} />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-ink-tertiary">
            <span className="max-w-[75%] truncate">
              Q: {front.replace(/[#*`$\n]+/g, " ").trim()}
            </span>
            <span className="font-mono">FSRS</span>
          </div>
        </div>
      </div>
    </div>
  );
}

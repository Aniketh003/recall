"use client";

import { clsx } from "clsx";
import type { ReactNode } from "react";

interface TooltipProps {
  content: string;
  shortcut?: string;
  side?: "top" | "bottom";
  children: ReactNode;
}

export function Tooltip({
  content,
  shortcut,
  side = "bottom",
  children,
}: TooltipProps) {
  return (
    <span className="group/tooltip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={clsx(
          "pointer-events-none absolute left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1.5 rounded-md border border-border-strong bg-surface-elevated px-2 py-1 text-[11px] font-medium whitespace-nowrap text-ink opacity-0 shadow-lg transition-opacity duration-150 group-focus-within/tooltip:opacity-100 group-hover/tooltip:opacity-100 sm:inline-flex",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5"
        )}
      >
        <span>{content}</span>
        {shortcut && (
          <kbd className="rounded border border-border bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-tertiary">
            {shortcut}
          </kbd>
        )}
      </span>
    </span>
  );
}

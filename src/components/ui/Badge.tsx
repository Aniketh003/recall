import { clsx } from "clsx";
import type { ReactNode } from "react";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info";

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "border-border bg-surface-elevated text-ink-secondary",
  accent: "border-accent/30 bg-accent/12 text-accent",
  success:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  danger:
    "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
};

export function Badge({
  variant = "neutral",
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap tabular-nums",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

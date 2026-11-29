import type { DeckAccent } from "./types";

export const ACCENT_META: Record<
  DeckAccent,
  {
    label: string;
    dot: string;
    ring: string;
    softBg: string;
    text: string;
    bar: string;
  }
> = {
  indigo: {
    label: "Indigo",
    dot: "bg-indigo-400",
    ring: "ring-indigo-400/50",
    softBg: "bg-indigo-500/12",
    text: "text-indigo-500 dark:text-indigo-300",
    bar: "bg-indigo-400",
  },
  emerald: {
    label: "Emerald",
    dot: "bg-emerald-400",
    ring: "ring-emerald-400/50",
    softBg: "bg-emerald-500/12",
    text: "text-emerald-600 dark:text-emerald-300",
    bar: "bg-emerald-400",
  },
  amber: {
    label: "Amber",
    dot: "bg-amber-400",
    ring: "ring-amber-400/50",
    softBg: "bg-amber-500/12",
    text: "text-amber-600 dark:text-amber-300",
    bar: "bg-amber-400",
  },
  rose: {
    label: "Rose",
    dot: "bg-rose-400",
    ring: "ring-rose-400/50",
    softBg: "bg-rose-500/12",
    text: "text-rose-600 dark:text-rose-300",
    bar: "bg-rose-400",
  },
  sky: {
    label: "Sky",
    dot: "bg-sky-400",
    ring: "ring-sky-400/50",
    softBg: "bg-sky-500/12",
    text: "text-sky-600 dark:text-sky-300",
    bar: "bg-sky-400",
  },
  violet: {
    label: "Violet",
    dot: "bg-violet-400",
    ring: "ring-violet-400/50",
    softBg: "bg-violet-500/12",
    text: "text-violet-600 dark:text-violet-300",
    bar: "bg-violet-400",
  },
};

export const ACCENT_LIST: DeckAccent[] = [
  "indigo",
  "emerald",
  "amber",
  "rose",
  "sky",
  "violet",
];

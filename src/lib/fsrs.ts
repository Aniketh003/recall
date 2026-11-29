import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card as FsrsCard,
  type Grade,
} from "ts-fsrs";
import type { Flashcard, ReviewRating } from "./types";

const scheduler = fsrs({
  request_retention: 0.9,
  enable_fuzz: true,
  enable_short_term: true,
});

export interface CardSchedulingShape {
  state: number;
  due: Date | string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReview: Date | string | null;
}

export function dbCardToFsrsCard(card: CardSchedulingShape, now = new Date()): FsrsCard {
  if (card.reps === 0 && card.state === 0) {
    return createEmptyCard(now);
  }
  return {
    due: card.due instanceof Date ? card.due : new Date(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduledDays,
    learning_steps: 0,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as State,
    last_review: card.lastReview
      ? card.lastReview instanceof Date
        ? card.lastReview
        : new Date(card.lastReview)
      : undefined,
  };
}

export function formatInterval(due: Date, now: Date): string {
  const diffMs = Math.max(0, due.getTime() - now.getTime());
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo`;
  const years = (days / 365).toFixed(1).replace(/\.0$/, "");
  return `${years}y`;
}

export interface IntervalPreview {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

export function previewIntervals(
  card: CardSchedulingShape,
  now = new Date()
): IntervalPreview {
  const fsrsCard = dbCardToFsrsCard(card, now);
  const record = scheduler.repeat(fsrsCard, now);
  return {
    again: formatInterval(record[Rating.Again].card.due, now),
    hard: formatInterval(record[Rating.Hard].card.due, now),
    good: formatInterval(record[Rating.Good].card.due, now),
    easy: formatInterval(record[Rating.Easy].card.due, now),
  };
}

function ratingToGrade(rating: ReviewRating): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

export function scheduleReview(
  card: CardSchedulingShape,
  rating: ReviewRating,
  now = new Date()
) {
  const fsrsCard = dbCardToFsrsCard(card, now);
  const result = scheduler.next(fsrsCard, now, ratingToGrade(rating));
  const next = result.card;

  const prevReview = card.lastReview
    ? card.lastReview instanceof Date
      ? card.lastReview
      : new Date(card.lastReview)
    : null;
  const elapsedDays = prevReview
    ? Math.max(0, Math.round((now.getTime() - prevReview.getTime()) / 86_400_000))
    : 0;

  return {
    state: Number(next.state),
    due: next.due,
    stability: next.stability,
    difficulty: next.difficulty,
    elapsedDays,
    scheduledDays: next.scheduled_days,
    reps: next.reps,
    lapses: next.lapses,
    lastReview: next.last_review ?? now,
  };
}

export function getCardStateLabel(card: Pick<Flashcard, "state" | "reps" | "due" | "scheduledDays">): {
  label: "New" | "Learning" | "Mastered" | "Due";
  tone: "new" | "learning" | "mastered" | "due";
} {
  if (card.state === 0 && card.reps === 0) {
    return { label: "New", tone: "new" };
  }
  const dueTime = new Date(card.due).getTime();
  if (dueTime <= Date.now()) {
    return { label: "Due", tone: "due" };
  }
  if (card.state === 2 && card.scheduledDays >= 7) {
    return { label: "Mastered", tone: "mastered" };
  }
  return { label: "Learning", tone: "learning" };
}

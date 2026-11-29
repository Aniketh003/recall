import type { CardRow } from "@/lib/db/schema";
import type { DeckAccent, Flashcard } from "@/lib/types";

const VALID_ACCENTS = new Set<DeckAccent>([
  "indigo",
  "emerald",
  "amber",
  "rose",
  "sky",
  "violet",
]);

export function normalizeAccent(value: string): DeckAccent {
  return VALID_ACCENTS.has(value as DeckAccent)
    ? (value as DeckAccent)
    : "indigo";
}

export function serializeCard(row: CardRow): Flashcard {
  return {
    id: row.id,
    deckId: row.deckId,
    front: row.front,
    back: row.back,
    tags: row.tags ?? [],
    state: row.state,
    due: row.due.toISOString(),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsedDays: row.elapsedDays,
    scheduledDays: row.scheduledDays,
    reps: row.reps,
    lapses: row.lapses,
    lastReview: row.lastReview ? row.lastReview.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

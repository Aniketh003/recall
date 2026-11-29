import type { CardDoc } from "@/lib/db/schema";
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

export function serializeCard(doc: CardDoc): Flashcard {
  return {
    id: doc._id,
    deckId: doc.deckId,
    front: doc.front,
    back: doc.back,
    tags: doc.tags ?? [],
    subdeck: doc.subdeck ?? "",
    state: doc.state,
    due: doc.due.toISOString(),
    stability: doc.stability,
    difficulty: doc.difficulty,
    elapsedDays: doc.elapsedDays,
    scheduledDays: doc.scheduledDays,
    reps: doc.reps,
    lapses: doc.lapses,
    lastReview: doc.lastReview ? doc.lastReview.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

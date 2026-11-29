import { getCollections } from "@/lib/db";
import type { CardDoc, DeckDoc } from "@/lib/db/schema";
import { normalizeAccent, serializeCard } from "@/lib/serializers";
import { shuffleArray } from "@/lib/shuffle";
import type { DeckSummary, Flashcard, StatsSummary } from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

function summarizeDeck(
  deck: DeckDoc,
  deckCards: CardDoc[],
  nowMs: number,
  reviewedNewToday = 0
): DeckSummary {
  let newCount = 0;
  let learningCount = 0;
  let masteredCount = 0;
  let nonNewDueCount = 0;

  for (const c of deckCards) {
    const isNew = c.state === 0 && c.reps === 0;
    if (isNew) {
      newCount++;
    } else if (c.state === 2 && c.scheduledDays >= 7) {
      masteredCount++;
      if (c.due.getTime() <= nowMs) nonNewDueCount++;
    } else {
      learningCount++;
      if (c.due.getTime() <= nowMs) nonNewDueCount++;
    }
  }

  const remainingNewAllowance = Math.max(
    0,
    deck.dailyNewLimit - reviewedNewToday
  );
  const dueCount = nonNewDueCount + Math.min(newCount, remainingNewAllowance);

  return {
    id: deck._id,
    name: deck.name,
    description: deck.description,
    accent: normalizeAccent(deck.accent),
    dailyNewLimit: deck.dailyNewLimit,
    createdAt: deck.createdAt.toISOString(),
    updatedAt: deck.updatedAt.toISOString(),
    totalCards: deckCards.length,
    newCount,
    learningCount,
    masteredCount,
    dueCount,
  };
}

export async function listDeckSummaries(): Promise<DeckSummary[]> {
  const { decks, cards, reviewLogs } = await getCollections();
  const todayUtc = startOfTodayUtc();

  const [allDecks, allCards, todayDistinctReviewed] = await Promise.all([
    decks.find({}).sort({ updatedAt: -1 }).toArray(),
    cards.find({}).toArray(),
    reviewLogs
      .aggregate<{ _id: string; cnt: number }>([
        { $match: { reviewedAt: { $gte: todayUtc } } },
        { $group: { _id: { deckId: "$deckId", cardId: "$cardId" } } },
        { $group: { _id: "$_id.deckId", cnt: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const nowMs = Date.now();
  const reviewedMap = new Map<string, number>();
  for (const row of todayDistinctReviewed) {
    reviewedMap.set(row._id, row.cnt);
  }

  const cardsByDeck = new Map<string, CardDoc[]>();
  for (const card of allCards) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  return allDecks.map((deck) =>
    summarizeDeck(
      deck,
      cardsByDeck.get(deck._id) ?? [],
      nowMs,
      reviewedMap.get(deck._id) ?? 0
    )
  );
}

export async function getDeckWithCards(
  deckId: string,
  options?: { q?: string; filter?: string; mode?: "study" | "cram" }
): Promise<{ deck: DeckSummary; cards: Flashcard[] } | null> {
  const { decks, cards } = await getCollections();
  const deckDoc = await decks.findOne({ _id: deckId });
  if (!deckDoc) return null;

  const deckCards = await cards
    .find({ deckId })
    .sort({ due: 1, createdAt: -1 })
    .toArray();

  const nowMs = Date.now();
  const deck = summarizeDeck(deckDoc, deckCards, nowMs);

  let serialized = deckCards.map(serializeCard);

  if (options?.mode === "study") {
    const dueReview = serialized.filter(
      (c) => !(c.state === 0 && c.reps === 0) && new Date(c.due).getTime() <= nowMs
    );
    const newCards = serialized
      .filter((c) => c.state === 0 && c.reps === 0)
      .slice(0, deckDoc.dailyNewLimit);
    serialized = [...dueReview, ...newCards];
  } else if (options?.mode === "cram") {
    serialized = [...serialized];
  }

  const query = options?.q?.trim().toLowerCase();
  if (query) {
    serialized = serialized.filter(
      (c) =>
        c.front.toLowerCase().includes(query) ||
        c.back.toLowerCase().includes(query) ||
        c.tags.some((t) => t.toLowerCase().includes(query))
    );
  }

  const filter = options?.filter;
  if (filter === "new") {
    serialized = serialized.filter((c) => c.state === 0 && c.reps === 0);
  } else if (filter === "due") {
    serialized = serialized.filter(
      (c) => (c.state === 0 && c.reps === 0) || new Date(c.due).getTime() <= nowMs
    );
  } else if (filter === "mastered") {
    serialized = serialized.filter((c) => c.state === 2 && c.scheduledDays >= 7);
  }

  return { deck, cards: serialized };
}

export async function getStatsSummary(): Promise<StatsSummary> {
  const { reviewLogs } = await getCollections();
  const since84Days = new Date(Date.now() - 84 * 24 * 60 * 60 * 1000);
  const since7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [logs, deckSummaries] = await Promise.all([
    reviewLogs
      .find({ reviewedAt: { $gte: since84Days } })
      .sort({ reviewedAt: -1 })
      .toArray(),
    listDeckSummaries(),
  ]);

  const countsByDate = new Map<string, number>();
  let reviewedToday = 0;
  let last7Total = 0;
  let last7Passed = 0;

  const todayKey = new Date().toISOString().slice(0, 10);

  for (const log of logs) {
    const dayKey = log.reviewedAt.toISOString().slice(0, 10);
    countsByDate.set(dayKey, (countsByDate.get(dayKey) ?? 0) + 1);
    if (dayKey === todayKey) {
      reviewedToday++;
    }
    if (log.reviewedAt >= since7Days) {
      last7Total++;
      if (log.rating >= 2) {
        last7Passed++;
      }
    }
  }

  let streakDays = 0;
  const cursor = new Date();
  if ((countsByDate.get(todayKey) ?? 0) === 0) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  for (let i = 0; i < 84; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if ((countsByDate.get(key) ?? 0) > 0) {
      streakDays++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }

  const heatmap: Array<{ date: string; count: number }> = [];
  for (let offset = 83; offset >= 0; offset--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - offset);
    const key = d.toISOString().slice(0, 10);
    heatmap.push({ date: key, count: countsByDate.get(key) ?? 0 });
  }

  const totalDue = deckSummaries.reduce((acc, d) => acc + d.dueCount, 0);

  return {
    streakDays,
    reviewedToday,
    totalDue,
    retentionRate7d:
      last7Total > 0 ? Math.round((last7Passed / last7Total) * 100) : null,
    dbMode: "mongodb",
    heatmap,
  };
}

export async function cardExistsInDeck(deckId: string, cardId: string) {
  const { cards } = await getCollections();
  return cards.findOne({ _id: cardId, deckId });
}

export async function getMultiDeckStudyQueue(
  deckIds: string[],
  options: { mode: "study" | "cram"; shuffle: boolean; limit?: number }
): Promise<{
  decks: DeckSummary[];
  cards: Flashcard[];
  totalAvailable: number;
} | null> {
  const validIds = Array.from(
    new Set(deckIds.map((id) => id.trim()).filter((id) => UUID_REGEX.test(id)))
  );
  if (validIds.length === 0) return null;

  const { decks, cards } = await getCollections();
  const [selectedDecks, allCards] = await Promise.all([
    decks
      .find({ _id: { $in: validIds } })
      .sort({ updatedAt: -1 })
      .toArray(),
    cards
      .find({ deckId: { $in: validIds } })
      .sort({ due: 1, createdAt: -1 })
      .toArray(),
  ]);

  if (selectedDecks.length === 0) return null;

  const nowMs = Date.now();
  const cardsByDeck = new Map<string, CardDoc[]>();
  for (const card of allCards) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  const summaries: DeckSummary[] = [];
  let combinedQueue: Flashcard[] = [];

  for (const deck of selectedDecks) {
    const deckCards = cardsByDeck.get(deck._id) ?? [];
    summaries.push(summarizeDeck(deck, deckCards, nowMs));

    const serialized = deckCards.map(serializeCard);
    if (options.mode === "cram") {
      combinedQueue.push(...serialized);
    } else {
      const dueReview = serialized.filter(
        (c) => !(c.state === 0 && c.reps === 0) && new Date(c.due).getTime() <= nowMs
      );
      const newCards = serialized
        .filter((c) => c.state === 0 && c.reps === 0)
        .slice(0, deck.dailyNewLimit);
      combinedQueue.push(...dueReview, ...newCards);
    }
  }

  const totalAvailable = combinedQueue.length;
  if (options.shuffle) {
    combinedQueue = shuffleArray(combinedQueue);
  }
  if (options.limit && options.limit > 0) {
    combinedQueue = combinedQueue.slice(0, options.limit);
  }

  return {
    decks: summaries,
    cards: combinedQueue,
    totalAvailable,
  };
}

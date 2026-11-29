import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, getDbMode } from "@/lib/db";
import { cards, decks, reviewLogs } from "@/lib/db/schema";
import { normalizeAccent, serializeCard } from "@/lib/serializers";
import { shuffleArray } from "@/lib/shuffle";
import type { DeckSummary, Flashcard, StatsSummary } from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function listDeckSummaries(): Promise<DeckSummary[]> {
  const db = await getDb();
  const [allDecks, allCards, todayNewReviewed] = await Promise.all([
    db.select().from(decks).orderBy(desc(decks.updatedAt)),
    db.select().from(cards),
    db
      .select({
        deckId: reviewLogs.deckId,
        cnt: sql<number>`count(distinct ${reviewLogs.cardId})::int`,
      })
      .from(reviewLogs)
      .where(gte(reviewLogs.reviewedAt, startOfTodayUtc()))
      .groupBy(reviewLogs.deckId),
  ]);

  const nowMs = Date.now();
  const reviewedMap = new Map<string, number>();
  for (const row of todayNewReviewed) {
    reviewedMap.set(row.deckId, Number(row.cnt));
  }

  const cardsByDeck = new Map<string, typeof allCards>();
  for (const card of allCards) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  return allDecks.map((deck) => {
    const deckCards = cardsByDeck.get(deck.id) ?? [];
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
      deck.dailyNewLimit - (reviewedMap.get(deck.id) ?? 0)
    );
    const dueNewCount = Math.min(newCount, remainingNewAllowance);
    const dueCount = nonNewDueCount + dueNewCount;

    return {
      id: deck.id,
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
  });
}

export async function getDeckWithCards(
  deckId: string,
  options?: { q?: string; filter?: string; mode?: "study" | "cram" }
): Promise<{ deck: DeckSummary; cards: Flashcard[] } | null> {
  const db = await getDb();
  const [deckRow] = await db.select().from(decks).where(eq(decks.id, deckId));
  if (!deckRow) return null;

  const deckCards = await db
    .select()
    .from(cards)
    .where(eq(cards.deckId, deckId))
    .orderBy(asc(cards.due), desc(cards.createdAt));

  const nowMs = Date.now();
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

  const dueCount = nonNewDueCount + Math.min(newCount, deckRow.dailyNewLimit);

  let serialized = deckCards.map(serializeCard);

  if (options?.mode === "study") {
    const dueReview = serialized.filter(
      (c) => !(c.state === 0 && c.reps === 0) && new Date(c.due).getTime() <= nowMs
    );
    const newCards = serialized
      .filter((c) => c.state === 0 && c.reps === 0)
      .slice(0, deckRow.dailyNewLimit);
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

  return {
    deck: {
      id: deckRow.id,
      name: deckRow.name,
      description: deckRow.description,
      accent: normalizeAccent(deckRow.accent),
      dailyNewLimit: deckRow.dailyNewLimit,
      createdAt: deckRow.createdAt.toISOString(),
      updatedAt: deckRow.updatedAt.toISOString(),
      totalCards: deckCards.length,
      newCount,
      learningCount,
      masteredCount,
      dueCount,
    },
    cards: serialized,
  };
}

export async function getStatsSummary(): Promise<StatsSummary> {
  const db = await getDb();
  const since84Days = new Date(Date.now() - 84 * 24 * 60 * 60 * 1000);
  const since7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [logs, deckSummaries] = await Promise.all([
    db
      .select()
      .from(reviewLogs)
      .where(gte(reviewLogs.reviewedAt, since84Days))
      .orderBy(desc(reviewLogs.reviewedAt)),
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

  // Compute streak ending today or yesterday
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
    dbMode: getDbMode(),
    heatmap,
  };
}

export async function cardExistsInDeck(deckId: string, cardId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(cards)
    .where(and(eq(cards.id, cardId), eq(cards.deckId, deckId)));
  return row ?? null;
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

  const db = await getDb();
  const [selectedDecks, allCards] = await Promise.all([
    db
      .select()
      .from(decks)
      .where(inArray(decks.id, validIds))
      .orderBy(desc(decks.updatedAt)),
    db
      .select()
      .from(cards)
      .where(inArray(cards.deckId, validIds))
      .orderBy(asc(cards.due), desc(cards.createdAt)),
  ]);

  if (selectedDecks.length === 0) return null;

  const nowMs = Date.now();
  const cardsByDeck = new Map<string, typeof allCards>();
  for (const card of allCards) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  const summaries: DeckSummary[] = [];
  let combinedQueue: Flashcard[] = [];

  for (const deck of selectedDecks) {
    const deckCards = cardsByDeck.get(deck.id) ?? [];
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

    const dueCount = nonNewDueCount + Math.min(newCount, deck.dailyNewLimit);
    summaries.push({
      id: deck.id,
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
    });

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

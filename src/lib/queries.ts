import type { Filter, Sort } from "mongodb";
import { getCollections } from "@/lib/db";
import type { CardDoc, DeckDoc } from "@/lib/db/schema";
import { normalizeAccent, serializeCard } from "@/lib/serializers";
import { shuffleArray } from "@/lib/shuffle";
import type {
  DeckFolderNode,
  DeckSummary,
  Flashcard,
  StatsSummary,
} from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEFAULT_MAX_HYDRATED_BYTES = 2_000_000;
const STUDY_INITIAL_HYDRATE_LIMIT = 30;

const CARD_SUMMARY_PROJECTION = {
  _id: 1,
  deckId: 1,
  subdeck: 1,
  state: 1,
  reps: 1,
  scheduledDays: 1,
  due: 1,
  createdAt: 1,
} as const;

type CardMeta = Pick<
  CardDoc,
  | "_id"
  | "deckId"
  | "subdeck"
  | "state"
  | "reps"
  | "scheduledDays"
  | "due"
  | "createdAt"
>;

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesSubdeck(
  cardSubdeck: string | undefined,
  targetSubdeck: string
): boolean {
  const norm = cardSubdeck?.trim();
  if (!norm) return false;
  return norm === targetSubdeck || norm.startsWith(`${targetSubdeck}::`);
}

function buildFolderTree(
  deckCards: CardMeta[],
  nowMs: number
): DeckFolderNode[] {
  const roots: DeckFolderNode[] = [];
  const nodeMap = new Map<string, DeckFolderNode>();

  for (const card of deckCards) {
    const raw = card.subdeck?.trim();
    if (!raw) continue;
    const parts = raw
      .split("::")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) continue;

    const isNew = card.state === 0 && card.reps === 0;
    const isLearning = !isNew && !(card.state === 2 && card.scheduledDays >= 7);
    const isDue = !isNew && card.due.getTime() <= nowMs;

    let parentList = roots;
    let currentPath = "";
    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}::${part}` : part;
      let node = nodeMap.get(currentPath);
      if (!node) {
        node = {
          name: part,
          path: currentPath,
          totalCards: 0,
          newCount: 0,
          learningCount: 0,
          dueCount: 0,
          children: [],
        };
        nodeMap.set(currentPath, node);
        parentList.push(node);
      }
      node.totalCards++;
      if (isNew) node.newCount++;
      if (isLearning) node.learningCount++;
      if (isDue) node.dueCount++;
      parentList = node.children;
    }
  }

  const sortNodes = (nodes: DeckFolderNode[]) => {
    nodes.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
    for (const n of nodes) {
      if (n.children.length > 0) sortNodes(n.children);
    }
  };
  sortNodes(roots);

  return roots;
}

function summarizeDeck(
  deck: DeckDoc,
  deckCards: CardMeta[],
  nowMs: number,
  reviewedNewToday = 0,
  includeFolders = true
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

  const folders = includeFolders ? buildFolderTree(deckCards, nowMs) : [];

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
    ...(folders.length > 0 ? { folders } : {}),
  };
}

async function hydrateCardsWithByteBudget(
  cardIds: string[],
  maxBytes = DEFAULT_MAX_HYDRATED_BYTES
): Promise<{ cards: Flashcard[]; overflowIds: string[] }> {
  if (cardIds.length === 0) {
    return { cards: [], overflowIds: [] };
  }

  const { cards } = await getCollections();
  const docs = await cards.find({ _id: { $in: cardIds } }).toArray();
  const byId = new Map<string, CardDoc>(docs.map((d) => [d._id, d]));

  const hydrated: Flashcard[] = [];
  const overflowIds: string[] = [];
  let runningBytes = 0;

  for (let i = 0; i < cardIds.length; i++) {
    const id = cardIds[i];
    const doc = byId.get(id);
    if (!doc) continue;

    const estBytes = doc.front.length + doc.back.length;
    if (hydrated.length > 0 && runningBytes + estBytes > maxBytes) {
      for (let j = i; j < cardIds.length; j++) {
        if (byId.has(cardIds[j])) {
          overflowIds.push(cardIds[j]);
        }
      }
      break;
    }

    hydrated.push(serializeCard(doc));
    runningBytes += estBytes;
  }

  return { cards: hydrated, overflowIds };
}

export async function getCardsByIds(
  cardIds: string[],
  maxBytes = DEFAULT_MAX_HYDRATED_BYTES
): Promise<{ cards: Flashcard[]; overflowIds: string[] }> {
  const validIds = Array.from(
    new Set(cardIds.map((id) => id.trim()).filter((id) => UUID_REGEX.test(id)))
  );
  return hydrateCardsWithByteBudget(validIds, maxBytes);
}

export async function listDeckSummaries(): Promise<DeckSummary[]> {
  const { decks, cards, reviewLogs } = await getCollections();
  const todayUtc = startOfTodayUtc();

  const [allDecks, allCardMeta, todayDistinctReviewed] = await Promise.all([
    decks.find({}).sort({ updatedAt: -1 }).toArray(),
    cards.find({}, { projection: CARD_SUMMARY_PROJECTION }).toArray(),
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

  const cardsByDeck = new Map<string, CardMeta[]>();
  for (const card of allCardMeta) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  return allDecks.map((deck) =>
    summarizeDeck(
      deck,
      cardsByDeck.get(deck._id) ?? [],
      nowMs,
      reviewedMap.get(deck._id) ?? 0,
      false
    )
  );
}

export interface DeckWithCardsResult {
  deck: DeckSummary;
  cards: Flashcard[];
  remainingIds: string[];
  totalMatching: number;
  nextOffset: number;
  hasMore: boolean;
}

export async function getDeckWithCards(
  deckId: string,
  options?: {
    q?: string;
    filter?: string;
    subdeck?: string;
    sort?: "due" | "newest" | "oldest";
    mode?: "study" | "cram";
    includeCards?: boolean;
    offset?: number;
    page?: number;
    limit?: number;
  }
): Promise<DeckWithCardsResult | null> {
  const { decks, cards, reviewLogs } = await getCollections();
  const deckDoc = await decks.findOne({ _id: deckId });
  if (!deckDoc) return null;

  const todayUtc = startOfTodayUtc();
  const nowDate = new Date();
  const nowMs = nowDate.getTime();
  const targetSubdeck = options?.subdeck?.trim() || "";

  const [allMeta, todayReviewedRows] = await Promise.all([
    cards
      .find({ deckId }, { projection: CARD_SUMMARY_PROJECTION })
      .sort({ due: 1, createdAt: -1 })
      .toArray(),
    reviewLogs
      .aggregate<{ cnt: number }>([
        { $match: { deckId, reviewedAt: { $gte: todayUtc } } },
        { $group: { _id: "$cardId" } },
        { $count: "cnt" },
      ])
      .toArray(),
  ]);

  const reviewedTodayCount = todayReviewedRows[0]?.cnt ?? 0;
  const deck = summarizeDeck(deckDoc, allMeta, nowMs, reviewedTodayCount);

  if (options?.mode === "study" || options?.mode === "cram") {
    const studyPool = targetSubdeck
      ? allMeta.filter((c) => matchesSubdeck(c.subdeck, targetSubdeck))
      : allMeta;
    let targetIds: string[];
    if (options.mode === "study") {
      const dueReviewIds = studyPool
        .filter(
          (c) =>
            !(c.state === 0 && c.reps === 0) && c.due.getTime() <= nowMs
        )
        .map((c) => c._id);
      const remainingAllowance = Math.max(
        0,
        deckDoc.dailyNewLimit - reviewedTodayCount
      );
      const newIds = studyPool
        .filter((c) => c.state === 0 && c.reps === 0)
        .slice(0, remainingAllowance)
        .map((c) => c._id);
      targetIds = [...dueReviewIds, ...newIds];
    } else {
      targetIds = studyPool.map((c) => c._id);
    }

    const headIds = targetIds.slice(0, STUDY_INITIAL_HYDRATE_LIMIT);
    const tailIds = targetIds.slice(STUDY_INITIAL_HYDRATE_LIMIT);
    const { cards: hydrated, overflowIds } = await hydrateCardsWithByteBudget(
      headIds,
      DEFAULT_MAX_HYDRATED_BYTES
    );
    const remainingIds = [...overflowIds, ...tailIds];

    return {
      deck,
      cards: hydrated,
      remainingIds,
      totalMatching: targetIds.length,
      nextOffset: hydrated.length,
      hasMore: remainingIds.length > 0,
    };
  }

  // Browse / search / pagination mode
  const limit = Math.min(50, Math.max(1, options?.limit ?? 24));
  const offset =
    options?.offset !== undefined && options.offset >= 0
      ? options.offset
      : options?.page && options.page > 1
        ? (options.page - 1) * limit
        : 0;

  const conditions: Filter<CardDoc>[] = [{ deckId }];

  if (targetSubdeck) {
    conditions.push({
      subdeck: { $regex: new RegExp(`^${escapeRegex(targetSubdeck)}(?:::|$)`) },
    });
  }

  const filter = options?.filter;
  if (filter === "new") {
    conditions.push({ state: 0, reps: 0 });
  } else if (filter === "due") {
    conditions.push({
      $or: [{ state: 0, reps: 0 }, { due: { $lte: nowDate } }],
    });
  } else if (filter === "mastered") {
    conditions.push({ state: 2, scheduledDays: { $gte: 7 } });
  }

  const query = options?.q?.trim();
  if (query) {
    const rx = new RegExp(escapeRegex(query), "i");
    conditions.push({
      $or: [{ front: rx }, { back: rx }, { tags: rx }],
    });
  }

  const mongoFilter: Filter<CardDoc> =
    conditions.length === 1 ? conditions[0] : { $and: conditions };

  const mongoSort: Sort =
    options?.sort === "newest"
      ? { createdAt: -1 }
      : options?.sort === "oldest"
        ? { createdAt: 1 }
        : { due: 1, createdAt: -1 };

  if (options?.includeCards === false) {
    const hasFilter = Boolean(
      targetSubdeck || (filter && filter !== "all") || query
    );
    const totalMatching = hasFilter
      ? await cards.countDocuments(mongoFilter)
      : allMeta.length;

    return {
      deck,
      cards: [],
      remainingIds: [],
      totalMatching,
      nextOffset: 0,
      hasMore: totalMatching > 0,
    };
  }

  const [totalMatching, pageIdDocs] = await Promise.all([
    cards.countDocuments(mongoFilter),
    cards
      .find(mongoFilter, { projection: { _id: 1 } })
      .sort(mongoSort)
      .skip(offset)
      .limit(limit)
      .toArray(),
  ]);

  const pageIds = pageIdDocs.map((d) => d._id);
  const { cards: hydrated } = await hydrateCardsWithByteBudget(
    pageIds,
    DEFAULT_MAX_HYDRATED_BYTES
  );

  const nextOffset = offset + hydrated.length;

  return {
    deck,
    cards: hydrated,
    remainingIds: [],
    totalMatching,
    nextOffset,
    hasMore: nextOffset < totalMatching,
  };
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
  return cards.findOne(
    { _id: cardId, deckId },
    { projection: CARD_SUMMARY_PROJECTION }
  );
}

export async function getMultiDeckStudyQueue(
  deckIds: string[],
  options: { mode: "study" | "cram"; shuffle: boolean; limit?: number }
): Promise<{
  decks: DeckSummary[];
  cards: Flashcard[];
  remainingIds: string[];
  totalAvailable: number;
} | null> {
  const validIds = Array.from(
    new Set(deckIds.map((id) => id.trim()).filter((id) => UUID_REGEX.test(id)))
  );
  if (validIds.length === 0) return null;

  const { decks, cards, reviewLogs } = await getCollections();
  const todayUtc = startOfTodayUtc();

  const [selectedDecks, allMeta, todayDistinctReviewed] = await Promise.all([
    decks
      .find({ _id: { $in: validIds } })
      .sort({ updatedAt: -1 })
      .toArray(),
    cards
      .find({ deckId: { $in: validIds } }, { projection: CARD_SUMMARY_PROJECTION })
      .sort({ due: 1, createdAt: -1 })
      .toArray(),
    reviewLogs
      .aggregate<{ _id: string; cnt: number }>([
        {
          $match: {
            deckId: { $in: validIds },
            reviewedAt: { $gte: todayUtc },
          },
        },
        { $group: { _id: { deckId: "$deckId", cardId: "$cardId" } } },
        { $group: { _id: "$_id.deckId", cnt: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  if (selectedDecks.length === 0) return null;

  const nowMs = Date.now();
  const reviewedMap = new Map<string, number>();
  for (const row of todayDistinctReviewed) {
    reviewedMap.set(row._id, row.cnt);
  }

  const cardsByDeck = new Map<string, CardMeta[]>();
  for (const card of allMeta) {
    const list = cardsByDeck.get(card.deckId);
    if (list) list.push(card);
    else cardsByDeck.set(card.deckId, [card]);
  }

  const summaries: DeckSummary[] = [];
  let targetIds: string[] = [];

  for (const deck of selectedDecks) {
    const deckMeta = cardsByDeck.get(deck._id) ?? [];
    const reviewedToday = reviewedMap.get(deck._id) ?? 0;
    summaries.push(summarizeDeck(deck, deckMeta, nowMs, reviewedToday));

    if (options.mode === "cram") {
      targetIds.push(...deckMeta.map((c) => c._id));
    } else {
      const dueReviewIds = deckMeta
        .filter(
          (c) =>
            !(c.state === 0 && c.reps === 0) && c.due.getTime() <= nowMs
        )
        .map((c) => c._id);
      const remainingAllowance = Math.max(
        0,
        deck.dailyNewLimit - reviewedToday
      );
      const newIds = deckMeta
        .filter((c) => c.state === 0 && c.reps === 0)
        .slice(0, remainingAllowance)
        .map((c) => c._id);
      targetIds.push(...dueReviewIds, ...newIds);
    }
  }

  if (options.shuffle) {
    targetIds = shuffleArray(targetIds);
  }
  if (options.limit && options.limit > 0) {
    targetIds = targetIds.slice(0, options.limit);
  }

  const headIds = targetIds.slice(0, STUDY_INITIAL_HYDRATE_LIMIT);
  const tailIds = targetIds.slice(STUDY_INITIAL_HYDRATE_LIMIT);
  const { cards: hydrated, overflowIds } = await hydrateCardsWithByteBudget(
    headIds,
    DEFAULT_MAX_HYDRATED_BYTES
  );
  const remainingIds = [...overflowIds, ...tailIds];

  return {
    decks: summaries,
    cards: hydrated,
    remainingIds,
    totalAvailable: targetIds.length,
  };
}

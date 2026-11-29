import { MongoClient, type Collection, type Db } from "mongodb";
import crypto from "node:crypto";
import type { CardDoc, DeckDoc, MetaDoc, ReviewLogDoc } from "./schema";

type MongoGlobals = {
  __recallMongoClient?: MongoClient;
  __recallMongoUri?: string;
  __recallMongoReadyPromise?: Promise<void>;
};

const g = globalThis as unknown as MongoGlobals;

const STARTER_CARDS: Array<{ front: string; back: string; tags: string[] }> = [
  {
    front: "What makes **FSRS** better than classic Anki SM-2?",
    back: `**FSRS** (Free Spaced Repetition Scheduler) models memory stability and difficulty directly from your review history.

- Fewer total reviews for the same target retention (default \`90%\`)
- Adapts smoothly when you miss or breeze through cards
- 4 intuitive ratings: \`Again (1)\`, \`Hard (2)\`, \`Good (3)\`, \`Easy (4)\``,
    tags: ["fsrs", "recall"],
  },
  {
    front: "What are the essential **Study Mode** keyboard shortcuts?",
    back: `- \`Space\` — Flip between Front and Back
- \`1\` \`2\` \`3\` \`4\` — Rate **Again / Hard / Good / Easy**
- \`E\` — Quick-edit the current card inline
- \`S\` — Shuffle remaining cards
- \`Esc\` — Exit back to the deck
- \`⌘K\` — Open Command Palette anywhere`,
    tags: ["shortcuts"],
  },
  {
    front:
      "Which valve separates the left atrium and left ventricle? {{c1::mitral valve::bicuspid valve}}",
    back: `The **mitral (bicuspid) valve** prevents systolic backflow from the left ventricle into the left atrium.

- Best auscultated at the **5th intercostal space, midclavicular line** (cardiac apex)
- Mnemonic: *L-A-M-B* — Left Atrium, Mitral / Bicuspid`,
    tags: ["cardiology", "anatomy"],
  },
  {
    front: "Write a **TypeScript** generic debounce helper signature & core timer logic.",
    back: `\`\`\`ts
export function debounce<T extends (...args: never[]) => void>(
  fn: T,
  waitMs: number
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}
\`\`\``,
    tags: ["typescript"],
  },
  {
    front: "State **Bayes' Theorem** for conditional probability.",
    back: `$$P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)}$$

- $P(A)$: Prior probability
- $P(B \\mid A)$: Likelihood
- $P(A \\mid B)$: Posterior probability`,
    tags: ["math", "probability"],
  },
];

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured. Add your MongoDB Atlas connection string to .env.local or Vercel Environment Variables."
    );
  }
  return uri;
}

function getDbName(): string {
  return process.env.MONGODB_DB?.trim() || "recall";
}

function getOrCreateClient(): MongoClient {
  const uri = getMongoUri();
  if (g.__recallMongoClient && g.__recallMongoUri === uri) {
    return g.__recallMongoClient;
  }

  // Serverless-optimized pool configuration for Vercel Functions + MongoDB Atlas M0 Free Tier:
  // - maxPoolSize: 5 prevents exhausting Atlas M0's 500-connection limit across concurrent Lambda instances
  // - minPoolSize: 0 avoids holding idle open connections when traffic is quiet
  // - maxIdleTimeMS: 15000 releases idle connections quickly after serverless bursts
  // - connectTimeoutMS / serverSelectionTimeoutMS: accommodate Atlas TLS/SRV handshake while failing fast if IP allowlist blocks
  // - socketTimeoutMS: 30000 ensures stalled sockets are always closed cleanly
  const client = new MongoClient(uri, {
    maxPoolSize: 5,
    minPoolSize: 0,
    maxIdleTimeMS: 15_000,
    connectTimeoutMS: 10_000,
    socketTimeoutMS: 30_000,
    serverSelectionTimeoutMS: 8_000,
  });

  g.__recallMongoClient = client;
  g.__recallMongoUri = uri;
  g.__recallMongoReadyPromise = undefined;
  return client;
}

async function ensureIndexesAndSeed(db: Db) {
  const decks = db.collection<DeckDoc>("decks");
  const cards = db.collection<CardDoc>("cards");
  const reviewLogs = db.collection<ReviewLogDoc>("review_logs");
  const meta = db.collection<MetaDoc>("meta");

  await Promise.all([
    cards.createIndex({ deckId: 1, due: 1 }),
    cards.createIndex({ deckId: 1, due: 1, createdAt: -1 }),
    cards.createIndex({ deckId: 1, subdeck: 1, due: 1 }),
    cards.createIndex({ deckId: 1, frontHash: 1 }),
    cards.createIndex({ deckId: 1, createdAt: -1 }),
    cards.createIndex({ deckId: 1, state: 1 }),
    reviewLogs.createIndex({ reviewedAt: -1 }),
    reviewLogs.createIndex({ deckId: 1, reviewedAt: -1 }),
    reviewLogs.createIndex({ cardId: 1 }),
  ]);

  const seededMarker = await meta.findOne({ _id: "seeded" });
  if (seededMarker) return;

  const existingDecks = await decks.countDocuments();
  if (existingDecks === 0) {
    const now = new Date();
    const deckId = crypto.randomUUID();

    await decks.insertOne({
      _id: deckId,
      name: "Welcome to Recall",
      description:
        "A quick tour of FSRS scheduling, cloze recall, keyboard shortcuts, Markdown, code, and LaTeX math.",
      accent: "indigo",
      dailyNewLimit: 20,
      createdAt: now,
      updatedAt: now,
    });

    await cards.insertMany(
      STARTER_CARDS.map((card) => ({
        _id: crypto.randomUUID(),
        deckId,
        front: card.front,
        back: card.back,
        tags: card.tags,
        state: 0,
        due: now,
        stability: 0,
        difficulty: 0,
        elapsedDays: 0,
        scheduledDays: 0,
        reps: 0,
        lapses: 0,
        lastReview: null,
        createdAt: now,
        updatedAt: now,
      }))
    );
  }

  await meta.updateOne(
    { _id: "seeded" },
    { $setOnInsert: { _id: "seeded", seededAt: new Date() } },
    { upsert: true }
  );
}

export interface RecallCollections {
  db: Db;
  decks: Collection<DeckDoc>;
  cards: Collection<CardDoc>;
  reviewLogs: Collection<ReviewLogDoc>;
  meta: Collection<MetaDoc>;
}

export async function getCollections(): Promise<RecallCollections> {
  const client = getOrCreateClient();
  const db = client.db(getDbName());

  if (!g.__recallMongoReadyPromise) {
    g.__recallMongoReadyPromise = (async () => {
      await client.connect();
      await ensureIndexesAndSeed(db);
    })().catch((err) => {
      g.__recallMongoReadyPromise = undefined;
      throw err;
    });
  }

  await g.__recallMongoReadyPromise;

  return {
    db,
    decks: db.collection<DeckDoc>("decks"),
    cards: db.collection<CardDoc>("cards"),
    reviewLogs: db.collection<ReviewLogDoc>("review_logs"),
    meta: db.collection<MetaDoc>("meta"),
  };
}

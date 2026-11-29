import { PGlite } from "@electric-sql/pglite";
import { neon } from "@neondatabase/serverless";
import { count } from "drizzle-orm";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type AppDb = NeonHttpDatabase<typeof schema>;

type DbGlobals = {
  __recallDb?: AppDb;
  __recallPglite?: PGlite;
  __recallReadyPromise?: Promise<void>;
  __recallDbMode?: "neon" | "pglite";
};

const g = globalThis as unknown as DbGlobals;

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
- \`Esc\` — Exit back to the deck
- \`⌘K\` — Open Command Palette anywhere`,
    tags: ["shortcuts"],
  },
  {
    front: "What is the time complexity of **Merge Sort**, and why?",
    back: `Merge Sort runs in $O(n \\log n)$ time in the worst, average, and best cases.

$$T(n) = 2T\\left(\\frac{n}{2}\\right) + O(n) = \\Theta(n \\log n)$$

Each level of recursion does linear $O(n)$ merge work across $\\log_2 n$ levels.`,
    tags: ["algorithms", "math"],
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

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "decks" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "name" text NOT NULL,
    "description" text DEFAULT '' NOT NULL,
    "accent" text DEFAULT 'indigo' NOT NULL,
    "daily_new_limit" integer DEFAULT 20 NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "cards" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "deck_id" uuid NOT NULL REFERENCES "decks"("id") ON DELETE CASCADE,
    "front" text NOT NULL,
    "back" text NOT NULL,
    "tags" text[] DEFAULT '{}'::text[] NOT NULL,
    "state" smallint DEFAULT 0 NOT NULL,
    "due" timestamp DEFAULT now() NOT NULL,
    "stability" double precision DEFAULT 0 NOT NULL,
    "difficulty" double precision DEFAULT 0 NOT NULL,
    "elapsed_days" integer DEFAULT 0 NOT NULL,
    "scheduled_days" integer DEFAULT 0 NOT NULL,
    "reps" integer DEFAULT 0 NOT NULL,
    "lapses" integer DEFAULT 0 NOT NULL,
    "last_review" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL,
    "updated_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "cards_deck_due_idx" ON "cards" ("deck_id", "due")`,
  `CREATE INDEX IF NOT EXISTS "cards_deck_state_idx" ON "cards" ("deck_id", "state")`,
  `CREATE TABLE IF NOT EXISTS "review_logs" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "card_id" uuid NOT NULL REFERENCES "cards"("id") ON DELETE CASCADE,
    "deck_id" uuid NOT NULL REFERENCES "decks"("id") ON DELETE CASCADE,
    "rating" smallint NOT NULL,
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "reviewed_at" timestamp DEFAULT now() NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS "review_logs_reviewed_at_idx" ON "review_logs" ("reviewed_at")`,
];

async function runStatement(statement: string) {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    const sqlClient = neon(dbUrl);
    // Use query() with template-free execution via sqlClient.query if available, or tagged call
    await sqlClient.query(statement);
    return;
  }
  if (g.__recallPglite) {
    await g.__recallPglite.exec(statement);
  }
}

function getOrCreateDb(): AppDb {
  const dbUrl = process.env.DATABASE_URL?.trim();
  const desiredMode = dbUrl ? "neon" : "pglite";

  if (g.__recallDb && g.__recallDbMode === desiredMode) {
    return g.__recallDb;
  }

  if (dbUrl) {
    const client = neon(dbUrl);
    const db = drizzleNeon(client, { schema });
    g.__recallDb = db;
    g.__recallDbMode = "neon";
    return db;
  }

  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const pg = g.__recallPglite ?? new PGlite(dataDir);
  g.__recallPglite = pg;

  const db = drizzlePglite(pg, { schema }) as unknown as AppDb;
  g.__recallDb = db;
  g.__recallDbMode = "pglite";
  return db;
}

async function seedIfEmpty(db: AppDb) {
  const [{ value: deckCount }] = await db
    .select({ value: count() })
    .from(schema.decks);

  if (Number(deckCount) > 0) {
    return;
  }

  // Only seed once per local workspace to avoid recreating if user intentionally deletes all decks
  const markerPath = path.join(process.cwd(), ".data", ".seeded");
  if (!process.env.DATABASE_URL?.trim() && fs.existsSync(markerPath)) {
    return;
  }

  const [createdDeck] = await db
    .insert(schema.decks)
    .values({
      name: "Welcome to Recall",
      description:
        "A quick tour of FSRS scheduling, keyboard shortcuts, Markdown, code, and LaTeX math.",
      accent: "indigo",
      dailyNewLimit: 20,
    })
    .returning();

  if (createdDeck) {
    await db.insert(schema.cards).values(
      STARTER_CARDS.map((card) => ({
        deckId: createdDeck.id,
        front: card.front,
        back: card.back,
        tags: card.tags,
      }))
    );
  }

  if (!process.env.DATABASE_URL?.trim()) {
    fs.mkdirSync(path.dirname(markerPath), { recursive: true });
    fs.writeFileSync(markerPath, new Date().toISOString(), "utf8");
  }
}

export async function getDb(): Promise<AppDb> {
  const db = getOrCreateDb();

  if (!g.__recallReadyPromise) {
    g.__recallReadyPromise = (async () => {
      if (!process.env.DATABASE_URL?.trim() && g.__recallPglite) {
        await g.__recallPglite.waitReady;
      }
      for (const stmt of SCHEMA_STATEMENTS) {
        await runStatement(stmt);
      }
      await seedIfEmpty(db);
    })().catch((err) => {
      g.__recallReadyPromise = undefined;
      throw err;
    });
  }

  await g.__recallReadyPromise;
  return db;
}

export function getDbMode(): "neon" | "pglite" {
  return process.env.DATABASE_URL?.trim() ? "neon" : "pglite";
}

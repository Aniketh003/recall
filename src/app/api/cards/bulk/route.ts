import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cards, decks } from "@/lib/db/schema";
import { normalizeAccent, serializeCard } from "@/lib/serializers";

const BulkCardsSchema = z.object({
  deckId: z.string().uuid().optional(),
  newDeck: z
    .object({
      name: z.string().trim().min(1).max(120),
      description: z.string().trim().max(500).optional().default(""),
      accent: z.string().optional().default("indigo"),
    })
    .optional(),
  skipDuplicates: z.boolean().optional().default(true),
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(1),
        back: z.string().trim().min(1),
        tags: z.array(z.string().trim()).optional().default([]),
      })
    )
    .min(1, "At least one card is required")
    .max(2000),
});

function normalizeFrontKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = BulkCardsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bulk payload" },
        { status: 400 }
      );
    }

    const db = await getDb();
    let targetDeckId = parsed.data.deckId;

    if (!targetDeckId) {
      if (!parsed.data.newDeck) {
        return NextResponse.json(
          { error: "Provide either deckId or newDeck" },
          { status: 400 }
        );
      }
      const [createdDeck] = await db
        .insert(decks)
        .values({
          name: parsed.data.newDeck.name,
          description: parsed.data.newDeck.description,
          accent: normalizeAccent(parsed.data.newDeck.accent),
        })
        .returning();
      targetDeckId = createdDeck.id;
    } else {
      const [existingDeck] = await db
        .select({ id: decks.id })
        .from(decks)
        .where(eq(decks.id, targetDeckId));
      if (!existingDeck) {
        return NextResponse.json({ error: "Target deck not found" }, { status: 404 });
      }
    }

    const existingFronts = new Set<string>();
    if (parsed.data.skipDuplicates) {
      const existing = await db
        .select({ front: cards.front })
        .from(cards)
        .where(eq(cards.deckId, targetDeckId));
      for (const row of existing) {
        existingFronts.add(normalizeFrontKey(row.front));
      }
    }

    const toInsert: Array<{
      deckId: string;
      front: string;
      back: string;
      tags: string[];
    }> = [];
    let skippedDuplicates = 0;

    for (const item of parsed.data.cards) {
      const key = normalizeFrontKey(item.front);
      if (parsed.data.skipDuplicates && existingFronts.has(key)) {
        skippedDuplicates++;
        continue;
      }
      if (parsed.data.skipDuplicates) {
        existingFronts.add(key);
      }
      toInsert.push({
        deckId: targetDeckId,
        front: item.front,
        back: item.back,
        tags: item.tags.map((t) => t.toLowerCase()).filter(Boolean).slice(0, 12),
      });
    }

    const inserted =
      toInsert.length > 0
        ? await db.insert(cards).values(toInsert).returning()
        : [];

    await db
      .update(decks)
      .set({ updatedAt: new Date() })
      .where(eq(decks.id, targetDeckId));

    return NextResponse.json(
      {
        deckId: targetDeckId,
        insertedCount: inserted.length,
        skippedDuplicates,
        cards: inserted.map(serializeCard),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/cards/bulk error:", err);
    return NextResponse.json(
      { error: "Failed to bulk import cards" },
      { status: 500 }
    );
  }
}

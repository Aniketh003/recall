import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollections } from "@/lib/db";
import type { CardDoc } from "@/lib/db/schema";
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
        subdeck: z.string().trim().max(300).optional().default(""),
      })
    )
    .min(1, "At least one card is required")
    .max(2000),
});

function normalizeFrontKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function hashFrontKey(front: string): string {
  return crypto
    .createHash("sha256")
    .update(normalizeFrontKey(front))
    .digest("hex")
    .slice(0, 24);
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

    const { decks, cards } = await getCollections();
    const now = new Date();
    let targetDeckId = parsed.data.deckId;

    const isNewDeckCreation = !targetDeckId;
    if (!targetDeckId) {
      if (!parsed.data.newDeck) {
        return NextResponse.json(
          { error: "Provide either deckId or newDeck" },
          { status: 400 }
        );
      }
      targetDeckId = crypto.randomUUID();
      await decks.insertOne({
        _id: targetDeckId,
        name: parsed.data.newDeck.name,
        description: parsed.data.newDeck.description,
        accent: normalizeAccent(parsed.data.newDeck.accent),
        dailyNewLimit: 20,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const existingDeck = await decks.findOne(
        { _id: targetDeckId },
        { projection: { _id: 1 } }
      );
      if (!existingDeck) {
        return NextResponse.json(
          { error: "Target deck not found" },
          { status: 404 }
        );
      }
    }

    const incomingHashes = parsed.data.cards.map((item) =>
      hashFrontKey(item.front)
    );
    const existingHashes = new Set<string>();
    const legacyExistingFronts = new Set<string>();

    if (parsed.data.skipDuplicates && !isNewDeckCreation) {
      const existingByHash = await cards
        .find(
          { deckId: targetDeckId, frontHash: { $in: incomingHashes } },
          { projection: { frontHash: 1 } }
        )
        .toArray();
      for (const row of existingByHash) {
        if (row.frontHash) existingHashes.add(row.frontHash);
      }
    }

    const toInsert: CardDoc[] = [];
    let skippedDuplicates = 0;

    for (let i = 0; i < parsed.data.cards.length; i++) {
      const item = parsed.data.cards[i];
      const fHash = incomingHashes[i];
      const key = normalizeFrontKey(item.front);

      if (
        parsed.data.skipDuplicates &&
        (existingHashes.has(fHash) || legacyExistingFronts.has(key))
      ) {
        skippedDuplicates++;
        continue;
      }
      if (parsed.data.skipDuplicates) {
        existingHashes.add(fHash);
        legacyExistingFronts.add(key);
      }
      toInsert.push({
        _id: crypto.randomUUID(),
        deckId: targetDeckId,
        front: item.front,
        back: item.back,
        tags: item.tags
          .map((t) => t.toLowerCase())
          .filter(Boolean)
          .slice(0, 12),
        ...(item.subdeck ? { subdeck: item.subdeck } : {}),
        frontHash: fHash,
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
      });
    }

    if (toInsert.length > 0) {
      await cards.insertMany(toInsert);
    }

    await decks.updateOne(
      { _id: targetDeckId },
      { $set: { updatedAt: now } }
    );

    return NextResponse.json(
      {
        deckId: targetDeckId,
        insertedCount: toInsert.length,
        skippedDuplicates,
        cards: toInsert.map(serializeCard),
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

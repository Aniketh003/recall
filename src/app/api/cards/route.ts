import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollections } from "@/lib/db";
import type { CardDoc } from "@/lib/db/schema";
import { serializeCard } from "@/lib/serializers";

const CreateCardSchema = z.object({
  deckId: z.string().uuid("Valid deckId is required"),
  front: z.string().trim().min(1, "Front side is required"),
  back: z.string().trim().min(1, "Back side is required"),
  tags: z.array(z.string().trim()).optional().default([]),
  subdeck: z.string().trim().max(300).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = CreateCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid card input" },
        { status: 400 }
      );
    }

    const { decks, cards } = await getCollections();
    const deck = await decks.findOne(
      { _id: parsed.data.deckId },
      { projection: { _id: 1 } }
    );
    if (!deck) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    const cleanTags = parsed.data.tags
      .map((t) => t.toLowerCase())
      .filter(Boolean)
      .slice(0, 12);

    const now = new Date();
    const doc: CardDoc = {
      _id: crypto.randomUUID(),
      deckId: parsed.data.deckId,
      front: parsed.data.front,
      back: parsed.data.back,
      tags: cleanTags,
      ...(parsed.data.subdeck ? { subdeck: parsed.data.subdeck } : {}),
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
    };

    await cards.insertOne(doc);
    await decks.updateOne(
      { _id: parsed.data.deckId },
      { $set: { updatedAt: now } }
    );

    return NextResponse.json({ card: serializeCard(doc) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/cards error:", err);
    return NextResponse.json(
      { error: "Failed to create card" },
      { status: 500 }
    );
  }
}

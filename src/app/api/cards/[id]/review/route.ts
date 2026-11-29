import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollections } from "@/lib/db";
import { scheduleReview } from "@/lib/fsrs";
import { serializeCard } from "@/lib/serializers";
import type { ReviewRating } from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ReviewSchema = z.object({
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  durationMs: z.number().int().min(0).max(600_000).optional().default(0),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid card ID" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Rating must be 1, 2, 3, or 4" },
        { status: 400 }
      );
    }

    const { cards, decks, reviewLogs } = await getCollections();
    const existing = await cards.findOne({ _id: id });
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const now = new Date();
    const nextSchedule = scheduleReview(
      existing,
      parsed.data.rating as ReviewRating,
      now
    );

    const updated = await cards.findOneAndUpdate(
      { _id: id },
      { $set: { ...nextSchedule, updatedAt: now } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    await Promise.all([
      reviewLogs.insertOne({
        _id: crypto.randomUUID(),
        cardId: existing._id,
        deckId: existing.deckId,
        rating: parsed.data.rating,
        durationMs: parsed.data.durationMs,
        reviewedAt: now,
      }),
      decks.updateOne(
        { _id: existing.deckId },
        { $set: { updatedAt: now } }
      ),
    ]);

    return NextResponse.json({ card: serializeCard(updated) });
  } catch (err) {
    console.error("POST /api/cards/[id]/review error:", err);
    return NextResponse.json(
      { error: "Failed to record review" },
      { status: 500 }
    );
  }
}

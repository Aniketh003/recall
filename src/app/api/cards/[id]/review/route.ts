import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cards, decks, reviewLogs } from "@/lib/db/schema";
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

    const db = await getDb();
    const [existing] = await db.select().from(cards).where(eq(cards.id, id));
    if (!existing) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const now = new Date();
    const nextSchedule = scheduleReview(
      existing,
      parsed.data.rating as ReviewRating,
      now
    );

    const [updated] = await db
      .update(cards)
      .set({
        ...nextSchedule,
        updatedAt: now,
      })
      .where(eq(cards.id, id))
      .returning();

    await Promise.all([
      db.insert(reviewLogs).values({
        cardId: existing.id,
        deckId: existing.deckId,
        rating: parsed.data.rating,
        durationMs: parsed.data.durationMs,
        reviewedAt: now,
      }),
      db
        .update(decks)
        .set({ updatedAt: now })
        .where(eq(decks.id, existing.deckId)),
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

import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cards, decks } from "@/lib/db/schema";
import { serializeCard } from "@/lib/serializers";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UpdateCardSchema = z.object({
  front: z.string().trim().min(1).optional(),
  back: z.string().trim().min(1).optional(),
  tags: z.array(z.string().trim()).optional(),
  resetProgress: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid card ID" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = UpdateCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid card input" },
        { status: 400 }
      );
    }

    const now = new Date();
    const updates: Partial<typeof cards.$inferInsert> = {
      updatedAt: now,
    };
    if (parsed.data.front !== undefined) updates.front = parsed.data.front;
    if (parsed.data.back !== undefined) updates.back = parsed.data.back;
    if (parsed.data.tags !== undefined) {
      updates.tags = parsed.data.tags
        .map((t) => t.toLowerCase())
        .filter(Boolean)
        .slice(0, 12);
    }
    if (parsed.data.resetProgress) {
      updates.state = 0;
      updates.due = now;
      updates.stability = 0;
      updates.difficulty = 0;
      updates.elapsedDays = 0;
      updates.scheduledDays = 0;
      updates.reps = 0;
      updates.lapses = 0;
      updates.lastReview = null;
    }

    const db = await getDb();
    const [updated] = await db
      .update(cards)
      .set(updates)
      .where(eq(cards.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    await db
      .update(decks)
      .set({ updatedAt: now })
      .where(eq(decks.id, updated.deckId));

    return NextResponse.json({ card: serializeCard(updated) });
  } catch (err) {
    console.error("PATCH /api/cards/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update card" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid card ID" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const [deleted] = await db
      .delete(cards)
      .where(eq(cards.id, id))
      .returning({ id: cards.id, deckId: cards.deckId });

    if (!deleted) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    await db
      .update(decks)
      .set({ updatedAt: new Date() })
      .where(eq(decks.id, deleted.deckId));

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/cards/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete card" },
      { status: 500 }
    );
  }
}

import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { cards, decks } from "@/lib/db/schema";
import { serializeCard } from "@/lib/serializers";

const CreateCardSchema = z.object({
  deckId: z.string().uuid("Valid deckId is required"),
  front: z.string().trim().min(1, "Front side is required"),
  back: z.string().trim().min(1, "Back side is required"),
  tags: z.array(z.string().trim()).optional().default([]),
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

    const db = await getDb();
    const [deck] = await db
      .select({ id: decks.id })
      .from(decks)
      .where(eq(decks.id, parsed.data.deckId));
    if (!deck) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    const cleanTags = parsed.data.tags
      .map((t) => t.toLowerCase())
      .filter(Boolean)
      .slice(0, 12);

    const [created] = await db
      .insert(cards)
      .values({
        deckId: parsed.data.deckId,
        front: parsed.data.front,
        back: parsed.data.back,
        tags: cleanTags,
      })
      .returning();

    await db
      .update(decks)
      .set({ updatedAt: new Date() })
      .where(eq(decks.id, parsed.data.deckId));

    return NextResponse.json({ card: serializeCard(created) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/cards error:", err);
    return NextResponse.json(
      { error: "Failed to create card" },
      { status: 500 }
    );
  }
}

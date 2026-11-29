import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { decks } from "@/lib/db/schema";
import { getDeckWithCards } from "@/lib/queries";
import { normalizeAccent } from "@/lib/serializers";

const UpdateDeckSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  accent: z.string().optional(),
  dailyNewLimit: z.number().int().min(1).max(500).optional(),
});

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid deck ID" }, { status: 400 });
  }

  try {
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? undefined;
    const filter = url.searchParams.get("filter") ?? undefined;
    const modeParam = url.searchParams.get("mode");
    const mode =
      modeParam === "study" || modeParam === "cram" ? modeParam : undefined;

    const result = await getDeckWithCards(id, { q, filter, mode });
    if (!result) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("GET /api/decks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to fetch deck" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid deck ID" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = UpdateDeckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const updates: Partial<typeof decks.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined)
      updates.description = parsed.data.description;
    if (parsed.data.accent !== undefined)
      updates.accent = normalizeAccent(parsed.data.accent);
    if (parsed.data.dailyNewLimit !== undefined)
      updates.dailyNewLimit = parsed.data.dailyNewLimit;

    const [updated] = await db
      .update(decks)
      .set(updates)
      .where(eq(decks.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    return NextResponse.json({
      deck: {
        ...updated,
        accent: normalizeAccent(updated.accent),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("PATCH /api/decks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update deck" },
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
    return NextResponse.json({ error: "Invalid deck ID" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const [deleted] = await db
      .delete(decks)
      .where(eq(decks.id, id))
      .returning({ id: decks.id });

    if (!deleted) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/decks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete deck" },
      { status: 500 }
    );
  }
}

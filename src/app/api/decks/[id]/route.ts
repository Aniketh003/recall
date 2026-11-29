import { NextResponse } from "next/server";
import { z } from "zod";
import { getCollections } from "@/lib/db";
import type { DeckDoc } from "@/lib/db/schema";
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
    const subdeck = url.searchParams.get("subdeck") ?? undefined;
    const sortParam = url.searchParams.get("sort");
    const sort =
      sortParam === "newest" || sortParam === "oldest" ? sortParam : "due";
    const modeParam = url.searchParams.get("mode");
    const mode =
      modeParam === "study" || modeParam === "cram" ? modeParam : undefined;
    const rawOffset = url.searchParams.get("offset");
    const rawPage = url.searchParams.get("page");
    const rawLimit = url.searchParams.get("limit");
    const includeCards = url.searchParams.get("includeCards") !== "false";

    const parsedOffset =
      rawOffset !== null ? Number.parseInt(rawOffset, 10) : undefined;
    const parsedPage =
      rawPage !== null ? Number.parseInt(rawPage, 10) : undefined;
    const parsedLimit =
      rawLimit !== null ? Number.parseInt(rawLimit, 10) : undefined;

    const result = await getDeckWithCards(id, {
      q,
      filter,
      subdeck,
      sort,
      mode,
      includeCards,
      offset:
        parsedOffset !== undefined && Number.isFinite(parsedOffset)
          ? Math.max(0, parsedOffset)
          : undefined,
      page:
        parsedPage !== undefined && Number.isFinite(parsedPage)
          ? Math.max(1, parsedPage)
          : undefined,
      limit:
        parsedLimit !== undefined && Number.isFinite(parsedLimit)
          ? Math.min(50, Math.max(1, parsedLimit))
          : undefined,
    });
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

    const { decks } = await getCollections();
    const updates: Partial<DeckDoc> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined)
      updates.description = parsed.data.description;
    if (parsed.data.accent !== undefined)
      updates.accent = normalizeAccent(parsed.data.accent);
    if (parsed.data.dailyNewLimit !== undefined)
      updates.dailyNewLimit = parsed.data.dailyNewLimit;

    const updated = await decks.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!updated) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    return NextResponse.json({
      deck: {
        id: updated._id,
        name: updated.name,
        description: updated.description,
        accent: normalizeAccent(updated.accent),
        dailyNewLimit: updated.dailyNewLimit,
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
    const { decks, cards, reviewLogs } = await getCollections();
    const deleted = await decks.findOneAndDelete({ _id: id });
    if (!deleted) {
      return NextResponse.json({ error: "Deck not found" }, { status: 404 });
    }

    await Promise.all([
      cards.deleteMany({ deckId: id }),
      reviewLogs.deleteMany({ deckId: id }),
    ]);

    return NextResponse.json({ deletedId: deleted._id });
  } catch (err) {
    console.error("DELETE /api/decks/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete deck" },
      { status: 500 }
    );
  }
}

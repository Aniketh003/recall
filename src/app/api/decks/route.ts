import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCollections } from "@/lib/db";
import { listDeckSummaries } from "@/lib/queries";
import { normalizeAccent } from "@/lib/serializers";

const CreateDeckSchema = z.object({
  name: z.string().trim().min(1, "Deck name is required").max(120),
  description: z.string().trim().max(500).optional().default(""),
  accent: z.string().optional().default("indigo"),
  dailyNewLimit: z.number().int().min(1).max(500).optional().default(20),
});

export async function GET() {
  try {
    const items = await listDeckSummaries();
    return NextResponse.json({ decks: items });
  } catch (err) {
    console.error("GET /api/decks error:", err);
    return NextResponse.json(
      { error: "Failed to load decks" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = CreateDeckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid deck input" },
        { status: 400 }
      );
    }

    const { decks } = await getCollections();
    const now = new Date();
    const doc = {
      _id: crypto.randomUUID(),
      name: parsed.data.name,
      description: parsed.data.description,
      accent: normalizeAccent(parsed.data.accent),
      dailyNewLimit: parsed.data.dailyNewLimit,
      createdAt: now,
      updatedAt: now,
    };

    await decks.insertOne(doc);

    return NextResponse.json(
      {
        deck: {
          id: doc._id,
          name: doc.name,
          description: doc.description,
          accent: normalizeAccent(doc.accent),
          dailyNewLimit: doc.dailyNewLimit,
          createdAt: doc.createdAt.toISOString(),
          updatedAt: doc.updatedAt.toISOString(),
          totalCards: 0,
          newCount: 0,
          learningCount: 0,
          masteredCount: 0,
          dueCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/decks error:", err);
    return NextResponse.json(
      { error: "Failed to create deck" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getMultiDeckStudyQueue } from "@/lib/queries";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawDecks = url.searchParams.get("decks") ?? "";
    const deckIds = rawDecks
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (deckIds.length === 0) {
      return NextResponse.json(
        { error: "Provide at least one deck ID in ?decks=" },
        { status: 400 }
      );
    }

    const modeParam = url.searchParams.get("mode");
    const mode = modeParam === "study" ? "study" : "cram";
    const shuffle = url.searchParams.get("shuffle") !== "0";
    const rawLimit = Number(url.searchParams.get("limit"));
    const limit =
      Number.isInteger(rawLimit) && rawLimit > 0
        ? Math.min(500, rawLimit)
        : undefined;

    const result = await getMultiDeckStudyQueue(deckIds, {
      mode,
      shuffle,
      limit,
    });

    if (!result) {
      return NextResponse.json(
        { error: "No matching decks found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("GET /api/study error:", err);
    return NextResponse.json(
      { error: "Failed to build mixed study session" },
      { status: 500 }
    );
  }
}

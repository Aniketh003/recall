import { NextResponse } from "next/server";
import { getCollections, isMongoConfigured } from "@/lib/db";

export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        db: "mongodb",
        error: "MONGODB_URI is not configured.",
      },
      { status: 503 }
    );
  }

  const start = Date.now();
  try {
    const { db } = await getCollections();
    await db.command({ ping: 1 });
    return NextResponse.json({
      ok: true,
      db: "mongodb",
      latencyMs: Date.now() - start,
    });
  } catch (err) {
    console.error("GET /api/health error:", err);
    return NextResponse.json(
      {
        ok: false,
        db: "mongodb",
        error:
          err instanceof Error ? err.message : "Failed to connect to MongoDB",
      },
      { status: 503 }
    );
  }
}

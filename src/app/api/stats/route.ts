import { NextResponse } from "next/server";
import { getStatsSummary } from "@/lib/queries";

export async function GET() {
  try {
    const stats = await getStatsSummary();
    return NextResponse.json(stats);
  } catch (err) {
    console.error("GET /api/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load stats" },
      { status: 500 }
    );
  }
}

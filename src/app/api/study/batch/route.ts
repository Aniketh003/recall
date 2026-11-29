import { NextResponse } from "next/server";
import { z } from "zod";
import { getCardsByIds } from "@/lib/queries";

const StudyBatchSchema = z.object({
  cardIds: z.array(z.string().uuid()).min(1).max(50),
});

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = StudyBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid batch payload" },
        { status: 400 }
      );
    }

    const result = await getCardsByIds(parsed.data.cardIds);
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/study/batch error:", err);
    return NextResponse.json(
      { error: "Failed to load study cards batch" },
      { status: 500 }
    );
  }
}

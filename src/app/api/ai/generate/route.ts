import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionRole } from "@/lib/auth-server";
import {
  generateFlashcardsWithGemini,
  type GenerateMode,
  type GenerateStyle,
} from "@/lib/gemini";

const MAX_PDF_BYTES = 15 * 1024 * 1024;

const VALID_STYLES = new Set<GenerateStyle>([
  "concise",
  "medical",
  "architecture",
  "technical",
  "exam",
]);

const JsonGenerateSchema = z.object({
  mode: z.enum(["topic", "notes", "pdf"]).default("topic"),
  topic: z.string().optional(),
  notes: z.string().optional(),
  count: z.number().int().min(1).max(30).default(10),
  style: z
    .enum(["concise", "medical", "architecture", "technical", "exam"])
    .default("concise"),
});

export async function POST(request: Request) {
  const role = await getServerSessionRole();
  if (role !== "owner") {
    return NextResponse.json(
      { error: "AI Studio is disabled for guest sessions." },
      { status: 403 }
    );
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";

    let mode: GenerateMode = "topic";
    let topic = "";
    let notes = "";
    let count = 10;
    let style: GenerateStyle = "concise";
    let pdfBase64: string | undefined;
    let pdfName: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const rawMode = String(form.get("mode") ?? "pdf");
      mode = rawMode === "topic" || rawMode === "notes" ? rawMode : "pdf";
      topic = String(form.get("topic") ?? "");
      notes = String(form.get("notes") ?? "");
      const rawCount = Number(form.get("count") ?? 10);
      count = Number.isFinite(rawCount) ? Math.min(30, Math.max(1, rawCount)) : 10;
      const rawStyle = String(form.get("style") ?? "concise");
      style = VALID_STYLES.has(rawStyle as GenerateStyle)
        ? (rawStyle as GenerateStyle)
        : "concise";

      const file = form.get("file");
      if (mode === "pdf") {
        if (!(file instanceof File)) {
          return NextResponse.json(
            { error: "Please attach a PDF file." },
            { status: 400 }
          );
        }
        if (file.size > MAX_PDF_BYTES) {
          return NextResponse.json(
            { error: "PDF must be 15 MB or smaller." },
            { status: 400 }
          );
        }
        if (
          file.type !== "application/pdf" &&
          !file.name.toLowerCase().endsWith(".pdf")
        ) {
          return NextResponse.json(
            { error: "Only PDF files are supported in PDF mode." },
            { status: 400 }
          );
        }
        const buf = Buffer.from(await file.arrayBuffer());
        pdfBase64 = buf.toString("base64");
        pdfName = file.name;
      }
    } else {
      const body = (await request.json()) as unknown;
      const parsed = JsonGenerateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid generator payload" },
          { status: 400 }
        );
      }
      mode = parsed.data.mode;
      topic = parsed.data.topic ?? "";
      notes = parsed.data.notes ?? "";
      count = parsed.data.count;
      style = parsed.data.style;
    }

    if (mode === "topic" && !topic.trim()) {
      return NextResponse.json(
        { error: "Enter a topic to generate flashcards." },
        { status: 400 }
      );
    }
    if (mode === "notes" && !notes.trim()) {
      return NextResponse.json(
        { error: "Paste some notes to convert into flashcards." },
        { status: 400 }
      );
    }

    const cards = await generateFlashcardsWithGemini({
      mode,
      topic,
      notes,
      pdfBase64,
      pdfName,
      count,
      style,
    });

    return NextResponse.json({ cards });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate flashcards";
    const status = message.includes("GEMINI_API_KEY") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

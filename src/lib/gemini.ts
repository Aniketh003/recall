import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";

export type GenerateMode = "topic" | "notes" | "pdf";
export type GenerateStyle =
  | "concise"
  | "medical"
  | "architecture"
  | "technical"
  | "exam";

export interface GenerateCardsInput {
  mode: GenerateMode;
  topic?: string;
  notes?: string;
  pdfBase64?: string;
  pdfName?: string;
  count: number;
  style: GenerateStyle;
}

export interface GeneratedCard {
  front: string;
  back: string;
  tags: string[];
}

const GeneratedResponseSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(1),
        back: z.string().min(1),
        tags: z.array(z.string()).default([]),
      })
    )
    .min(1),
});

const STYLE_GUIDANCE: Record<GenerateStyle, string> = {
  concise:
    "Keep fronts short, specific questions or prompts, and keep backs punchy (1-3 crisp bullets or 1-2 sentences) optimized for fast active recall.",
  medical:
    "Tailor for medical/clinical students (USMLE/MBBS/anatomy): use high-yield clinical vignettes, pathophysiology, mechanisms of action, first-line vs contraindicated treatments, and key differentiators. Use {{c1::key term::hint}} cloze syntax selectively when helpful.",
  architecture:
    "Tailor for architecture & design students: emphasize precedent buildings, architect & era, structural systems, material tectonics, spatial typology, daylighting/circulation, and key span or code rules.",
  technical:
    "Include precise technical details, fenced code blocks with language tags (```ts, ```py, ```sql, etc.) when code helps, and LaTeX math ($...$ or $$...$$) for formulas or complexity.",
  exam:
    "Write rigorous exam-style questions testing edge cases, trade-offs, and 'why/how' reasoning rather than trivial definitions.",
};

export async function generateFlashcardsWithGemini(
  input: GenerateCardsInput
): Promise<GeneratedCard[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add a Google AI Studio key to .env.local or Vercel environment variables."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });

  const systemInstruction = `You are an expert flashcard designer creating high-retention spaced-repetition cards.
Rules:
1. Create exactly ${input.count} distinct, atomic Front/Back flashcards (one concept per card).
2. ${STYLE_GUIDANCE[input.style]}
3. Use clean Markdown in front/back when helpful: inline code (\`...\`), fenced code blocks, bullet lists, and KaTeX LaTeX ($...$ inline, $$...$$ block).
4. Keep tags short, lowercase single-word or hyphenated slugs (1 to 3 tags per card).
5. Return ONLY valid JSON matching the requested schema.`;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (input.mode === "topic") {
    parts.push({
      text: `${systemInstruction}\n\nTopic to cover:\n${input.topic?.trim() ?? ""}`,
    });
  } else if (input.mode === "notes") {
    parts.push({
      text: `${systemInstruction}\n\nSource notes:\n"""\n${input.notes?.trim() ?? ""}\n"""`,
    });
  } else {
    if (!input.pdfBase64) {
      throw new Error("PDF data is required for PDF generation mode.");
    }
    parts.push({
      inlineData: {
        mimeType: "application/pdf",
        data: input.pdfBase64,
      },
    });
    parts.push({
      text: `${systemInstruction}\n\nExtract the highest-value concepts from the attached PDF${input.pdfName ? ` (${input.pdfName})` : ""} into ${input.count} flashcards.${input.topic?.trim() ? `\nFocus area: ${input.topic.trim()}` : ""}`,
    });
  }

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts }],
    config: {
      temperature: 0.4,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          cards: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
                tags: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ["front", "back", "tags"],
            },
          },
        },
        required: ["cards"],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response. Please try again.");
  }

  const parsedJson = JSON.parse(rawText) as unknown;
  const validated = GeneratedResponseSchema.parse(parsedJson);

  return validated.cards.map((card) => ({
    front: card.front.trim(),
    back: card.back.trim(),
    tags: card.tags
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter(Boolean)
      .slice(0, 4),
  }));
}

import type { Flashcard } from "./types";

export type ImportDelimiter = "auto" | "tab" | "comma" | "semicolon" | "pipe" | "colon";

export interface ParsedCard {
  front: string;
  back: string;
  tags: string[];
  subdeck?: string;
}

export interface ImportParseResult {
  format: "json" | "anki-tsv" | "csv" | "delimited";
  cards: ParsedCard[];
  skippedRows: number;
  warnings: string[];
}

const DELIMITER_CHAR: Record<Exclude<ImportDelimiter, "auto">, string> = {
  tab: "\t",
  comma: ",",
  semicolon: ";",
  pipe: "|",
  colon: "::",
};

function cleanAnkiHtml(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Only convert HTML entities/tags if HTML-like tags or entities appear
  const looksHtml = /<(br|div|p|b|strong|i|em|code|pre|ul|ol|li|span)[\s>/]/i.test(trimmed) ||
    /&(nbsp|lt|gt|amp|quot);/i.test(trimmed);

  if (!looksHtml) return trimmed;

  return trimmed
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/div>\s*<div>/gi, "\n")
    .replace(/<\/?div[^>]*>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p[^>]*>/gi, "")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<\/?(ul|ol|span)[^>]*>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[,\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  return [];
}

function parseRfc4180Csv(input: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function detectDelimiter(lines: string[]): {
  sep: string;
  format: ImportParseResult["format"];
} {
  let ankiSeparator: string | null = null;
  for (const line of lines.slice(0, 8)) {
    const m = line.match(/^#separator:(tab|comma|semicolon|pipe|colon|space)/i);
    if (m) {
      const kind = m[1].toLowerCase();
      if (kind === "tab") ankiSeparator = "\t";
      else if (kind === "comma") ankiSeparator = ",";
      else if (kind === "semicolon") ankiSeparator = ";";
      else if (kind === "pipe") ankiSeparator = "|";
      else if (kind === "colon") ankiSeparator = ":";
      else if (kind === "space") ankiSeparator = " ";
    }
  }
  if (ankiSeparator) {
    return {
      sep: ankiSeparator,
      format: ankiSeparator === "\t" ? "anki-tsv" : "csv",
    };
  }

  const sample = lines.filter((l) => l.trim() && !l.trimStart().startsWith("#")).slice(0, 10);
  const candidates: Array<{ sep: string; format: ImportParseResult["format"] }> = [
    { sep: "\t", format: "anki-tsv" },
    { sep: "::", format: "delimited" },
    { sep: "|", format: "delimited" },
    { sep: ";", format: "delimited" },
    { sep: ",", format: "csv" },
  ];

  let best = candidates[0];
  let bestScore = -1;

  for (const candidate of candidates) {
    const counts = sample.map((l) => l.split(candidate.sep).length - 1);
    const linesWithSep = counts.filter((c) => c >= 1).length;
    if (linesWithSep === 0) continue;
    const score = linesWithSep * 10 + (candidate.sep === "\t" ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return bestScore > 0 ? best : { sep: "\t", format: "delimited" };
}

function isHeaderRow(cols: string[]): boolean {
  const c0 = cols[0]?.trim().toLowerCase() ?? "";
  const c1 = cols[1]?.trim().toLowerCase() ?? "";
  const frontNames = new Set(["front", "question", "term", "prompt", "word"]);
  const backNames = new Set(["back", "answer", "definition", "meaning", "response"]);
  return frontNames.has(c0) && backNames.has(c1);
}

export function parseImportContent(
  rawText: string,
  delimiter: ImportDelimiter = "auto"
): ImportParseResult {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return { format: "delimited", cards: [], skippedRows: 0, warnings: [] };
  }

  const warnings: string[] = [];

  // 1. JSON detection
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && "cards" in parsed && Array.isArray((parsed as { cards: unknown[] }).cards)
          ? (parsed as { cards: unknown[] }).cards
          : null;

      if (list) {
        const cards: ParsedCard[] = [];
        let skipped = 0;
        for (const item of list) {
          if (!item || typeof item !== "object") {
            skipped++;
            continue;
          }
          const rec = item as Record<string, unknown>;
          const front = cleanAnkiHtml(String(rec.front ?? rec.question ?? rec.term ?? ""));
          const back = cleanAnkiHtml(String(rec.back ?? rec.answer ?? rec.definition ?? ""));
          if (!front || !back) {
            skipped++;
            continue;
          }
          cards.push({
            front,
            back,
            tags: parseTags(rec.tags),
          });
        }
        return { format: "json", cards, skippedRows: skipped, warnings };
      }
    } catch {
      warnings.push("Input started with { or [ but was not valid JSON; falling back to text parsing.");
    }
  }

  // 2. Strip Anki #comment headers while inspecting metadata
  const rawLines = trimmed.split(/\r?\n/);
  const detected =
    delimiter === "auto"
      ? detectDelimiter(rawLines)
      : {
          sep: DELIMITER_CHAR[delimiter],
          format: delimiter === "comma" ? ("csv" as const) : delimiter === "tab" ? ("anki-tsv" as const) : ("delimited" as const),
        };

  const dataText = rawLines
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n")
    .trim();

  if (!dataText) {
    return { format: detected.format, cards: [], skippedRows: 0, warnings };
  }

  let rows: string[][];
  if (detected.sep === "," || detected.sep === ";") {
    rows = parseRfc4180Csv(dataText, detected.sep);
  } else {
    rows = dataText.split(/\r?\n/).map((line) => line.split(detected.sep));
  }

  if (rows.length > 0 && isHeaderRow(rows[0])) {
    rows = rows.slice(1);
  }

  const cards: ParsedCard[] = [];
  let skipped = 0;

  for (const cols of rows) {
    if (cols.length === 1 && !cols[0].trim()) {
      continue;
    }
    if (cols.length < 2) {
      skipped++;
      continue;
    }
    const front = cleanAnkiHtml(cols[0] ?? "");
    const back = cleanAnkiHtml(cols[1] ?? "");
    const tags = cols[2] ? parseTags(cols[2]) : [];

    if (!front || !back) {
      skipped++;
      continue;
    }
    cards.push({ front, back, tags });
  }

  if (skipped > 0) {
    warnings.push(
      `Skipped ${skipped} line${skipped === 1 ? "" : "s"} missing a front or back side.`
    );
  }

  return {
    format: detected.format,
    cards,
    skippedRows: skipped,
    warnings,
  };
}

export function exportCardsToJson(
  deckName: string,
  deckDescription: string,
  cards: Flashcard[]
): string {
  return JSON.stringify(
    {
      deck: { name: deckName, description: deckDescription },
      exportedAt: new Date().toISOString(),
      cards: cards.map((c) => ({
        front: c.front,
        back: c.back,
        tags: c.tags,
      })),
    },
    null,
    2
  );
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportCardsToCsv(cards: Flashcard[]): string {
  const header = "front,back,tags";
  const lines = cards.map((c) =>
    [
      escapeCsvCell(c.front),
      escapeCsvCell(c.back),
      escapeCsvCell(c.tags.join(" ")),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}

export function exportCardsToAnkiTsv(cards: Flashcard[]): string {
  const header = "#separator:tab\n#html:false";
  const lines = cards.map((c) => {
    const front = c.front.replace(/\t/g, "  ").replace(/\r?\n/g, "<br>");
    const back = c.back.replace(/\t/g, "  ").replace(/\r?\n/g, "<br>");
    const tags = c.tags.join(" ");
    return tags ? `${front}\t${back}\t${tags}` : `${front}\t${back}`;
  });
  return [header, ...lines].join("\n");
}

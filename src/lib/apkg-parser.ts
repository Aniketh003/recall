import { unzipSync } from "fflate";
import { decompress as zstdDecompress } from "fzstd";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import type { ParsedCard } from "./import-parser";
import { compressBlobToDataUrl } from "./image-compress";

export type ApkgProgressCallback = (stage: string, percent: number) => void;

export interface ApkgParseResult {
  format: "anki-apkg";
  deckName: string;
  subDeckCount: number;
  imageCount: number;
  audioSkipped: number;
  cards: ParsedCard[];
  skippedRows: number;
  warnings: string[];
}

export interface ParseApkgOptions {
  fallbackDeckName?: string;
  wasmUrl?: string;
  compressImage?: (
    bytes: Uint8Array,
    filename: string
  ) => Promise<string | null>;
  onProgress?: ApkgProgressCallback;
}

interface NoteModelInfo {
  id: string;
  name: string;
  isCloze: boolean;
  fieldNames: string[];
}

const TEXT_DECODER = new TextDecoder("utf-8");

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  avif: "image/avif",
};

const INTERNAL_FIELD_NAMES = new Set([
  "id",
  "io-id",
  "guid",
  "original mask",
  "header",
  "footer",
  "sources",
  "image occlusion",
]);

const FRONT_FIELD_NAMES = new Set([
  "front",
  "question",
  "prompt",
  "term",
  "word",
  "expression",
  "text",
  "stem",
  "case",
  "vignette",
]);

const BACK_FIELD_NAMES = new Set([
  "back",
  "answer",
  "definition",
  "meaning",
  "extra",
  "notes",
  "explanation",
  "response",
]);

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
  "#39": "'",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  times: "×",
  divide: "÷",
  plusmn: "±",
  rarr: "→",
  larr: "←",
  uarr: "↑",
  darr: "↓",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  mu: "μ",
  micro: "μ",
  deg: "°",
};

let sqlJsPromise: Promise<SqlJsStatic> | null = null;
let cachedWasmUrl: string | undefined;

async function getSqlJs(wasmUrl?: string): Promise<SqlJsStatic> {
  if (!sqlJsPromise || cachedWasmUrl !== wasmUrl) {
    cachedWasmUrl = wasmUrl;
    sqlJsPromise = initSqlJs(
      wasmUrl ? { locateFile: () => wasmUrl } : undefined
    );
  }
  return sqlJsPromise;
}

function isZstdCompressed(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x28 &&
    bytes[1] === 0xb5 &&
    bytes[2] === 0x2f &&
    bytes[3] === 0xfd
  );
}

function maybeZstdDecompress(bytes: Uint8Array): Uint8Array {
  return isZstdCompressed(bytes) ? zstdDecompress(bytes) : bytes;
}

function findArchiveEntry(
  files: Record<string, Uint8Array>,
  targetName: string
): Uint8Array | undefined {
  if (files[targetName]) return files[targetName];
  const lower = targetName.toLowerCase();
  for (const [key, data] of Object.entries(files)) {
    const base = key.split("/").pop()?.toLowerCase();
    if (base === lower) return data;
  }
  return undefined;
}

/**
 * Pure-TS protobuf wire reader for Anki modern `.apkg` `media` manifest:
 * ```proto
 * message MediaEntries { repeated MediaEntry entries = 1; }
 * message MediaEntry   { string name = 1; uint32 size = 2; bytes sha1 = 3; }
 * ```
 */
function readVarint(
  buf: Uint8Array,
  offset: number
): { value: number; next: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length && shift <= 35) {
    const byte = buf[pos++];
    result += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) {
      return { value: result, next: pos };
    }
    shift += 7;
  }
  throw new Error("Malformed protobuf varint in Anki media manifest.");
}

function skipProtobufField(
  buf: Uint8Array,
  offset: number,
  wireType: number
): number {
  switch (wireType) {
    case 0:
      return readVarint(buf, offset).next;
    case 1:
      return Math.min(buf.length, offset + 8);
    case 2: {
      const len = readVarint(buf, offset);
      return Math.min(buf.length, len.next + len.value);
    }
    case 5:
      return Math.min(buf.length, offset + 4);
    default:
      return buf.length;
  }
}

function decodeMediaEntryName(entryBytes: Uint8Array): string | null {
  let pos = 0;
  while (pos < entryBytes.length) {
    const tag = readVarint(entryBytes, pos);
    pos = tag.next;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x07;

    if (fieldNumber === 1 && wireType === 2) {
      const len = readVarint(entryBytes, pos);
      const end = Math.min(entryBytes.length, len.next + len.value);
      return TEXT_DECODER.decode(entryBytes.subarray(len.next, end));
    }
    pos = skipProtobufField(entryBytes, pos, wireType);
  }
  return null;
}

function decodeProtobufMediaEntries(buf: Uint8Array): Record<string, string> {
  const mapping: Record<string, string> = {};
  let pos = 0;
  let index = 0;

  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    pos = tag.next;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x07;

    if (fieldNumber === 1 && wireType === 2) {
      const len = readVarint(buf, pos);
      const end = Math.min(buf.length, len.next + len.value);
      const name = decodeMediaEntryName(buf.subarray(len.next, end));
      if (name) {
        mapping[String(index)] = name;
      }
      index++;
      pos = end;
    } else {
      pos = skipProtobufField(buf, pos, wireType);
    }
  }

  return mapping;
}

function buildMediaLookup(files: Record<string, Uint8Array>): Map<string, string> {
  const lookup = new Map<string, string>();
  const rawMedia = findArchiveEntry(files, "media");
  if (!rawMedia || rawMedia.length === 0) return lookup;

  let keyToFilename: Record<string, string> = {};
  if (isZstdCompressed(rawMedia)) {
    const decompressed = zstdDecompress(rawMedia);
    keyToFilename = decodeProtobufMediaEntries(decompressed);
  } else {
    const text = TEXT_DECODER.decode(rawMedia).trim();
    if (text.startsWith("{")) {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.trim()) {
          keyToFilename[k] = v;
        }
      }
    } else {
      // Fallback in case uncompressed protobuf was ever stored
      keyToFilename = decodeProtobufMediaEntries(rawMedia);
    }
  }

  for (const [archiveKey, filename] of Object.entries(keyToFilename)) {
    const normalized = filename.trim();
    if (!normalized) continue;
    lookup.set(normalized, archiveKey);
    lookup.set(normalized.toLowerCase(), archiveKey);
    const basename = normalized.split("/").pop();
    if (basename) {
      if (!lookup.has(basename)) lookup.set(basename, archiveKey);
      const lowerBase = basename.toLowerCase();
      if (!lookup.has(lowerBase)) lookup.set(lowerBase, archiveKey);
    }
  }

  return lookup;
}

function resolveMediaArchiveKey(
  lookup: Map<string, string>,
  rawSrc: string
): string | null {
  const clean = rawSrc.trim().replace(/^(\.\/|\/)+/, "").split(/[?#]/)[0];
  if (!clean) return null;

  const candidates = new Set<string>([clean, clean.toLowerCase()]);
  try {
    const decoded = decodeURIComponent(clean);
    candidates.add(decoded);
    candidates.add(decoded.toLowerCase());
  } catch {
    // Ignore malformed URI escape sequences
  }

  for (const candidate of candidates) {
    const hit = lookup.get(candidate);
    if (hit) return hit;
    const base = candidate.split("/").pop();
    if (base) {
      const baseHit = lookup.get(base) ?? lookup.get(base.toLowerCase());
      if (baseHit) return baseHit;
    }
  }
  return null;
}

function inferImageMime(filename: string, bytes: Uint8Array): string {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46
  ) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_MIME_BY_EXT[ext] ?? "image/png";
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function defaultBrowserCompressImage(
  bytes: Uint8Array,
  filename: string
): Promise<string | null> {
  const mime = inferImageMime(filename, bytes);
  if (mime === "image/svg+xml") {
    return `data:image/png;base64,${uint8ToBase64(bytes)}`;
  }

  if (typeof document !== "undefined" && typeof Blob !== "undefined") {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: mime });
      return await compressBlobToDataUrl(blob, 960, 0.76);
    } catch {
      // Fallback to raw base64 if image decode fails
    }
  }

  const safeMime =
    mime === "image/png" ||
    mime === "image/jpeg" ||
    mime === "image/webp" ||
    mime === "image/gif"
      ? mime
      : "image/png";
  return `data:${safeMime};base64,${uint8ToBase64(bytes)}`;
}

function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&([a-zA-Z0-9#]+);/g,
    (full, entity: string): string => {
      const lower = entity.toLowerCase();
      if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower];
      if (lower.startsWith("#x")) {
        const code = Number.parseInt(lower.slice(2), 16);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
      }
      if (lower.startsWith("#")) {
        const code = Number.parseInt(lower.slice(1), 10);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
      }
      return full;
    }
  );
}

function extractImageSrcAndAlt(tag: string): { src: string; alt: string } {
  const srcMatch = tag.match(
    /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
  );
  const altMatch = tag.match(
    /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
  );
  return {
    src: (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "").trim(),
    alt: (altMatch?.[1] ?? altMatch?.[2] ?? altMatch?.[3] ?? "").trim(),
  };
}

function convertTableHtmlToMarkdown(tableHtml: string): string {
  const rowMatches = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  if (rowMatches.length === 0) return "";

  const rows: string[][] = [];
  for (const rowMatch of rowMatches) {
    const cellMatches = [
      ...rowMatch[1].matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi),
    ];
    if (cellMatches.length === 0) continue;
    rows.push(
      cellMatches.map((m) =>
        decodeHtmlEntities(
          m[1]
            .replace(/<br\s*\/?>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
        ).replace(/\|/g, "\\|")
      )
    );
  }

  if (rows.length === 0) return "";
  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => {
    const next = [...r];
    while (next.length < colCount) next.push("");
    return `| ${next.join(" | ")} |`;
  });
  const separator = `| ${Array(colCount).fill("---").join(" | ")} |`;
  return `\n\n${[padded[0], separator, ...padded.slice(1)].join("\n")}\n\n`;
}

async function ankiHtmlToMarkdown(
  rawHtml: string,
  resolveImage: (src: string) => Promise<string | null>,
  counters: { audioSkipped: number; missingImages: number }
): Promise<string> {
  if (!rawHtml || !rawHtml.trim()) return "";

  let html = rawHtml
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  html = html.replace(/\[sound:[^\]]+\]/gi, () => {
    counters.audioSkipped++;
    return "";
  });

  // Protect & normalize Anki MathJax / LaTeX delimiters
  html = html
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`)
    .replace(/\[\$\$\]([\s\S]*?)\[\/\$\$\]/gi, (_m, inner: string) => `\n\n$$\n${inner.trim()}\n$$\n\n`)
    .replace(/\[\$\]([\s\S]*?)\[\/\$\]/gi, (_m, inner: string) => `$${inner.trim()}$`)
    .replace(/\[latex\]([\s\S]*?)\[\/latex\]/gi, (_m, inner: string) => `$${inner.trim()}$`);

  // Inline referenced images via placeholders first
  const imgTokens: Array<{ token: string; replacement: string }> = [];
  const imgMatches = [...html.matchAll(/<img\b[^>]*>/gi)];
  for (let i = 0; i < imgMatches.length; i++) {
    const tag = imgMatches[i][0];
    const { src, alt } = extractImageSrcAndAlt(tag);
    const token = `RECALLIMGTOKEN${i}END`;
    let replacement = "";
    if (src) {
      if (src.startsWith("data:image/")) {
        replacement = `\n\n![${alt || "Diagram"}](${src})\n\n`;
      } else if (/^https?:\/\//i.test(src)) {
        replacement = `\n\n![${alt || "Diagram"}](${src})\n\n`;
      } else {
        const dataUrl = await resolveImage(src);
        if (dataUrl) {
          const label = alt || src.replace(/\.[^.]+$/, "").slice(0, 60) || "Diagram";
          replacement = `\n\n![${label}](${dataUrl})\n\n`;
        } else {
          counters.missingImages++;
        }
      }
    }
    imgTokens.push({ token, replacement });
  }

  let imgIdx = 0;
  html = html.replace(/<img\b[^>]*>/gi, () => {
    const entry = imgTokens[imgIdx++];
    return entry ? entry.token : "";
  });

  // Convert structural HTML to Markdown
  html = html
    .replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (m) =>
      convertTableHtmlToMarkdown(m)
    )
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
      const cleanCode = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ""));
      return `\n\n\`\`\`\n${cleanCode.trim()}\n\`\`\`\n\n`;
    })
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl: string, inner: string) => {
      const hashes = "#".repeat(Math.min(6, Math.max(1, Number(lvl))));
      return `\n\n${hashes} ${inner.trim()}\n\n`;
    })
    .replace(/<hr\s*\/?>/gi, "\n\n---\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/div>\s*<div[^>]*>/gi, "\n")
    .replace(/<\/?div[^>]*>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p[^>]*>/gi, "\n")
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, "^($1)")
    .replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, "_($1)")
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/?(ul|ol)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  html = decodeHtmlEntities(html);

  for (const { token, replacement } of imgTokens) {
    html = html.replace(token, replacement);
  }

  return html
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function listTables(db: Database): Set<string> {
  const res = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' OR type='view'"
  );
  const tables = new Set<string>();
  if (res[0]) {
    for (const row of res[0].values) {
      if (typeof row[0] === "string") {
        tables.add(row[0].toLowerCase());
      }
    }
  }
  return tables;
}

function readSchemaMetadata(db: Database): {
  decks: Map<string, string>;
  models: Map<string, NoteModelInfo>;
} {
  const tables = listTables(db);
  const decks = new Map<string, string>();
  const models = new Map<string, NoteModelInfo>();

  // Modern Anki v18 schema (`decks`, `notetypes`, `fields`)
  if (tables.has("decks") && tables.has("notetypes") && tables.has("fields")) {
    const deckRes = db.exec("SELECT id, name FROM decks");
    if (deckRes[0]) {
      for (const [idVal, nameVal] of deckRes[0].values) {
        if (idVal !== null && typeof nameVal === "string") {
          decks.set(String(idVal), nameVal.replace(/\x1f/g, "::").trim());
        }
      }
    }

    const ntRes = db.exec("SELECT id, name FROM notetypes");
    if (ntRes[0]) {
      for (const [idVal, nameVal] of ntRes[0].values) {
        if (idVal !== null) {
          const name = typeof nameVal === "string" ? nameVal : "Basic";
          models.set(String(idVal), {
            id: String(idVal),
            name,
            isCloze: name.toLowerCase().includes("cloze"),
            fieldNames: [],
          });
        }
      }
    }

    const fieldRes = db.exec(
      "SELECT ntid, name FROM fields ORDER BY ntid, ord"
    );
    if (fieldRes[0]) {
      for (const [ntidVal, nameVal] of fieldRes[0].values) {
        if (ntidVal === null) continue;
        const model = models.get(String(ntidVal));
        if (model) {
          model.fieldNames.push(typeof nameVal === "string" ? nameVal : "");
        }
      }
    }

    return { decks, models };
  }

  // Legacy Anki 2.0 / 2.1 schema (`col.decks`, `col.models` JSON)
  if (tables.has("col")) {
    const colRes = db.exec("SELECT decks, models FROM col LIMIT 1");
    if (colRes[0]?.values[0]) {
      const [decksJson, modelsJson] = colRes[0].values[0];
      if (typeof decksJson === "string" && decksJson.trim()) {
        const parsedDecks = JSON.parse(decksJson) as Record<
          string,
          { id?: number | string; name?: string }
        >;
        for (const [key, deck] of Object.entries(parsedDecks)) {
          const name = typeof deck?.name === "string" ? deck.name.trim() : "";
          if (name) {
            decks.set(String(deck?.id ?? key), name.replace(/\x1f/g, "::"));
          }
        }
      }

      if (typeof modelsJson === "string" && modelsJson.trim()) {
        const parsedModels = JSON.parse(modelsJson) as Record<
          string,
          {
            id?: number | string;
            name?: string;
            type?: number;
            flds?: Array<{ name?: string; ord?: number }>;
          }
        >;
        for (const [key, model] of Object.entries(parsedModels)) {
          const name = typeof model?.name === "string" ? model.name : "Basic";
          const flds = Array.isArray(model?.flds)
            ? [...model.flds]
                .sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
                .map((f) => (typeof f.name === "string" ? f.name : ""))
            : [];
          models.set(String(model?.id ?? key), {
            id: String(model?.id ?? key),
            name,
            isCloze:
              model?.type === 1 || name.toLowerCase().includes("cloze"),
            fieldNames: flds,
          });
        }
      }
    }
  }

  return { decks, models };
}

function chooseDeckName(
  usedDeckNames: string[],
  allDecks: Map<string, string>,
  fallbackDeckName?: string
): { deckName: string; subDeckCount: number } {
  const candidates = (
    usedDeckNames.length > 0 ? usedDeckNames : [...allDecks.values()]
  ).filter((name) => name && name.toLowerCase() !== "default");

  const unique = [...new Set(candidates)];
  if (unique.length === 0) {
    const cleanFallback = fallbackDeckName
      ? fallbackDeckName.replace(/\.apkg$/i, "").replace(/[_-]+/g, " ").trim()
      : "";
    return {
      deckName: cleanFallback || "Imported Anki Deck",
      subDeckCount: 1,
    };
  }

  const roots = new Set(unique.map((name) => name.split("::")[0].trim()));
  if (roots.size === 1) {
    const root = [...roots][0];
    return {
      deckName: root || unique[0],
      subDeckCount: unique.length,
    };
  }

  return {
    deckName: unique[0].split("::")[0].trim() || unique[0],
    subDeckCount: unique.length,
  };
}

function buildSubdeckTags(
  fullDeckName: string | undefined,
  rootDeckName: string
): string[] {
  if (!fullDeckName || fullDeckName.toLowerCase() === "default") return [];
  const parts = fullDeckName
    .split("::")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return [];
  const tail = parts[0] === rootDeckName ? parts.slice(1) : parts;
  return tail.map((p) => p.toLowerCase().replace(/\s+/g, "-"));
}

function buildSubdeckPath(
  fullDeckName: string | undefined,
  rootDeckName: string
): string {
  if (!fullDeckName || fullDeckName.toLowerCase() === "default") return "";
  const parts = fullDeckName
    .split("::")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1 && parts[0] === rootDeckName) return "";
  const tail = parts[0] === rootDeckName ? parts.slice(1) : parts;
  return tail.join("::");
}

function sanitizeTags(rawTags: string, extraTags: string[]): string[] {
  const merged = [
    ...rawTags
      .trim()
      .split(/\s+/)
      .map((t) => t.trim().replace(/^::+|::+$/g, ""))
      .filter(Boolean),
    ...extraTags,
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of merged) {
    const norm = tag.toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= 12) break;
  }
  return out;
}

export async function parseApkgBuffer(
  bytes: Uint8Array,
  options: ParseApkgOptions = {}
): Promise<ApkgParseResult> {
  const {
    fallbackDeckName,
    wasmUrl,
    compressImage = defaultBrowserCompressImage,
    onProgress,
  } = options;

  onProgress?.("Unpacking .apkg archive...", 10);

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error(
      "Could not open .apkg archive. Ensure this is a valid Anki package (.apkg)."
    );
  }

  const anki21b = findArchiveEntry(files, "collection.anki21b");
  const anki21 = findArchiveEntry(files, "collection.anki21");
  const anki2 = findArchiveEntry(files, "collection.anki2");

  let dbBytes: Uint8Array;
  try {
    if (anki21b && anki21b.length > 0) {
      onProgress?.("Decompressing modern Anki v18 database...", 25);
      dbBytes = maybeZstdDecompress(anki21b);
    } else if (anki21 && anki21.length > 0) {
      dbBytes = anki21;
    } else if (anki2 && anki2.length > 0) {
      dbBytes = anki2;
    } else {
      throw new Error(
        "No Anki collection database found inside this .apkg file."
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("collection database")) {
      throw err;
    }
    throw new Error(
      "Failed to decompress the Anki SQLite collection in this .apkg archive."
    );
  }

  onProgress?.("Indexing media attachments...", 35);
  const mediaLookup = buildMediaLookup(files);
  const mediaDataUrlCache = new Map<string, string | null>();
  const uniqueImagesInlined = new Set<string>();

  async function resolveImage(src: string): Promise<string | null> {
    const archiveKey = resolveMediaArchiveKey(mediaLookup, src);
    if (!archiveKey) return null;

    if (mediaDataUrlCache.has(archiveKey)) {
      return mediaDataUrlCache.get(archiveKey) ?? null;
    }

    const rawAsset = files[archiveKey];
    if (!rawAsset || rawAsset.length === 0) {
      mediaDataUrlCache.set(archiveKey, null);
      return null;
    }

    try {
      const decodedBytes = maybeZstdDecompress(rawAsset);
      const dataUrl = await compressImage(decodedBytes, src);
      mediaDataUrlCache.set(archiveKey, dataUrl);
      if (dataUrl) {
        uniqueImagesInlined.add(archiveKey);
      }
      return dataUrl;
    } catch {
      mediaDataUrlCache.set(archiveKey, null);
      return null;
    }
  }

  onProgress?.("Loading SQLite engine...", 45);
  const SQL = await getSqlJs(wasmUrl);
  const db = new SQL.Database(dbBytes);

  try {
    const { decks, models } = readSchemaMetadata(db);

    const noteRows = db.exec(
      `SELECT n.id, n.mid, n.tags, n.flds, MIN(c.did) AS did
       FROM notes n
       LEFT JOIN cards c ON c.nid = n.id
       GROUP BY n.id
       ORDER BY n.id`
    );

    const rows = noteRows[0]?.values ?? [];
    const usedDeckNames: string[] = [];
    for (const row of rows) {
      const did = row[4];
      if (did !== null && did !== undefined) {
        const dName = decks.get(String(did));
        if (dName) usedDeckNames.push(dName);
      }
    }

    const { deckName, subDeckCount } = chooseDeckName(
      usedDeckNames,
      decks,
      fallbackDeckName
    );

    const cards: ParsedCard[] = [];
    let skippedRows = 0;
    const counters = { audioSkipped: 0, missingImages: 0 };

    onProgress?.(
      mediaLookup.size > 0
        ? `Converting ${rows.length} cards & optimizing diagrams...`
        : `Converting ${rows.length} cards...`,
      55
    );

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const mid = row[1] !== null && row[1] !== undefined ? String(row[1]) : "";
      const rawTags = typeof row[2] === "string" ? row[2] : "";
      const rawFlds = typeof row[3] === "string" ? row[3] : "";
      const did = row[4] !== null && row[4] !== undefined ? String(row[4]) : "";

      const model = models.get(mid);
      const fieldNames = model?.fieldNames ?? [];
      const rawFields = rawFlds.split("\x1f");

      const indexedFields = rawFields.map((value, fIdx) => ({
        name: fieldNames[fIdx] ?? `Field ${fIdx + 1}`,
        raw: value,
      }));

      const contentFields = indexedFields.filter((f, fIdx) => {
        if (fIdx > 1 && INTERNAL_FIELD_NAMES.has(f.name.trim().toLowerCase())) {
          return false;
        }
        return !INTERNAL_FIELD_NAMES.has(f.name.trim().toLowerCase());
      });

      const activeFields =
        contentFields.length > 0 ? contentFields : indexedFields;

      const isCloze =
        Boolean(model?.isCloze) ||
        /\{\{c\d+::[\s\S]+?\}\}/.test(rawFields[0] ?? "");

      let frontMd = "";
      let backMd = "";

      if (isCloze) {
        const primaryRaw = activeFields[0]?.raw ?? rawFields[0] ?? "";
        const primaryMd = await ankiHtmlToMarkdown(
          primaryRaw,
          resolveImage,
          counters
        );
        const extraParts: string[] = [];
        for (const extraField of activeFields.slice(1)) {
          const md = await ankiHtmlToMarkdown(
            extraField.raw,
            resolveImage,
            counters
          );
          if (md) extraParts.push(md);
        }
        frontMd = primaryMd;
        backMd =
          extraParts.length > 0
            ? [primaryMd, ...extraParts].filter(Boolean).join("\n\n---\n\n")
            : primaryMd;
      } else {
        let frontIdx = activeFields.findIndex((f) =>
          FRONT_FIELD_NAMES.has(f.name.trim().toLowerCase())
        );
        if (frontIdx === -1) {
          frontIdx = activeFields.findIndex((f) => f.raw.trim().length > 0);
        }

        let backIdx = activeFields.findIndex(
          (f, i) =>
            i !== frontIdx && BACK_FIELD_NAMES.has(f.name.trim().toLowerCase())
        );
        if (backIdx === -1) {
          backIdx = activeFields.findIndex(
            (f, i) => i !== frontIdx && f.raw.trim().length > 0
          );
        }

        if (frontIdx >= 0) {
          frontMd = await ankiHtmlToMarkdown(
            activeFields[frontIdx].raw,
            resolveImage,
            counters
          );
        }

        const backSegments: string[] = [];
        if (backIdx >= 0) {
          const primaryBack = await ankiHtmlToMarkdown(
            activeFields[backIdx].raw,
            resolveImage,
            counters
          );
          if (primaryBack) backSegments.push(primaryBack);
        }

        for (let i = 0; i < activeFields.length; i++) {
          if (i === frontIdx || i === backIdx) continue;
          const md = await ankiHtmlToMarkdown(
            activeFields[i].raw,
            resolveImage,
            counters
          );
          if (!md) continue;
          const label = activeFields[i].name.trim();
          const hasGenericLabel = /^field \d+$/i.test(label);
          backSegments.push(
            !hasGenericLabel && label ? `**${label}:**\n${md}` : md
          );
        }

        backMd = backSegments.join("\n\n");
      }

      if (!frontMd || !backMd) {
        skippedRows++;
      } else {
        const rawDeckFullName = decks.get(did);
        const subTags = buildSubdeckTags(rawDeckFullName, deckName);
        const subdeck = buildSubdeckPath(rawDeckFullName, deckName);
        cards.push({
          front: frontMd,
          back: backMd,
          tags: sanitizeTags(rawTags, subTags),
          ...(subdeck ? { subdeck } : {}),
        });
      }

      if (onProgress && (idx % 25 === 0 || idx === rows.length - 1)) {
        const pct = Math.min(
          98,
          55 + Math.round(((idx + 1) / Math.max(1, rows.length)) * 43)
        );
        onProgress(
          `Processed ${idx + 1} / ${rows.length} notes...`,
          pct
        );
      }
    }

    const warnings: string[] = [];
    if (skippedRows > 0) {
      warnings.push(
        `Skipped ${skippedRows} note${skippedRows === 1 ? "" : "s"} missing a front or back side.`
      );
    }
    if (counters.audioSkipped > 0) {
      warnings.push(
        `Stripped ${counters.audioSkipped} Anki [sound:...] audio clip${counters.audioSkipped === 1 ? "" : "s"} (text and diagrams preserved).`
      );
    }
    if (counters.missingImages > 0) {
      warnings.push(
        `${counters.missingImages} image reference${counters.missingImages === 1 ? "" : "s"} could not be found inside the package.`
      );
    }

    onProgress?.("Ready to import", 100);

    return {
      format: "anki-apkg",
      deckName,
      subDeckCount,
      imageCount: uniqueImagesInlined.size,
      audioSkipped: counters.audioSkipped,
      cards,
      skippedRows,
      warnings,
    };
  } finally {
    db.close();
  }
}

export async function parseApkgFile(
  file: File,
  onProgress?: ApkgProgressCallback
): Promise<ApkgParseResult> {
  onProgress?.("Reading .apkg file...", 5);
  const buffer = await file.arrayBuffer();
  return parseApkgBuffer(new Uint8Array(buffer), {
    fallbackDeckName: file.name,
    wasmUrl: "/sql-wasm.wasm",
    onProgress,
  });
}

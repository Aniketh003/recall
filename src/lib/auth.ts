export const AUTH_COOKIE_NAME = "recall_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type SessionRole = "owner" | "guest";

export function isAuthEnabled(): boolean {
  return Boolean(
    process.env.APP_PASSCODE?.trim() || process.env.GUEST_PASSCODE?.trim()
  );
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) return secret;
  const passcode =
    process.env.APP_PASSCODE?.trim() ||
    process.env.GUEST_PASSCODE?.trim() ||
    "recall-local-dev";
  return `recall-hmac-${passcode}`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded =
    str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(
  role: SessionRole = "owner"
): Promise<string> {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = new TextEncoder().encode(JSON.stringify({ exp, role }));
  const payloadB64 = toBase64Url(payload);
  const key = await importHmacKey(getSigningSecret());
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function getSessionFromToken(
  token: string | undefined
): Promise<{ valid: boolean; role: SessionRole }> {
  if (!isAuthEnabled()) {
    return { valid: true, role: "owner" };
  }
  if (!token) {
    return { valid: false, role: "guest" };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, role: "guest" };
  }
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return { valid: false, role: "guest" };
  }

  try {
    const key = await importHmacKey(getSigningSecret());
    const sigBytes = fromBase64Url(sigB64);
    const sigCopy = new Uint8Array(sigBytes.length);
    sigCopy.set(sigBytes);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigCopy,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) {
      return { valid: false, role: "guest" };
    }

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(payloadJson) as {
      exp?: number;
      role?: string;
    };
    const notExpired =
      typeof parsed.exp === "number" && parsed.exp > Date.now();
    if (!notExpired) {
      return { valid: false, role: "guest" };
    }

    const role: SessionRole = parsed.role === "guest" ? "guest" : "owner";
    return { valid: true, role };
  } catch {
    return { valid: false, role: "guest" };
  }
}

export async function verifySessionToken(
  token: string | undefined
): Promise<boolean> {
  const session = await getSessionFromToken(token);
  return session.valid;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

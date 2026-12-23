import crypto from "crypto";

const BOOKING_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // 31 chars, excludes 0/O, 1/I/L

export function getAppSecret(): string {
  const secret = process.env.APP_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production" && process.env.DATABASE_URL && !process.env.VITEST) {
    throw new Error("APP_SECRET must be configured with at least 16 characters in production.");
  }
  return "pena-basanta-local-dev-secret-change-in-production-2026";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(hexKey, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateBookingCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += BOOKING_ALPHABET[bytes[i] % BOOKING_ALPHABET.length];
  }
  return `PB-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function generateAccessToken(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function signHmac(payload: string, secretOverride?: string): string {
  const key = secretOverride ?? getAppSecret();
  return crypto.createHmac("sha256", key).update(payload).digest("hex");
}

export function verifyHmac(payload: string, signature: string, secretOverride?: string): boolean {
  if (!signature || typeof signature !== "string") return false;
  const expected = signHmac(payload, secretOverride);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createSignedProofQuery(proofId: string, ttlSeconds = 300): { exp: number; sig: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = signHmac(`proof:${proofId}:${exp}`);
  return { exp, sig };
}

export function verifySignedProofQuery(proofId: string, expParam: string | null, sigParam: string | null): boolean {
  if (!expParam || !sigParam) return false;
  const exp = Number.parseInt(expParam, 10);
  if (!Number.isFinite(exp)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (exp < nowSec) return false;
  return verifyHmac(`proof:${proofId}:${exp}`, sigParam);
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

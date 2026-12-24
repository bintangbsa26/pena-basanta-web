import crypto from "crypto";
import { signHmac, verifyHmac } from "./crypto";
import type { AntiBotConfig } from "@/types/domain";

export interface LocalChallengePayload {
  mode: "local_hmac";
  nonce: string;
  issuedAt: number;
  signature: string;
}

export interface PowChallengePayload {
  mode: "pow_challenge";
  nonce: string;
  issuedAt: number;
  difficulty: number;
  signature: string;
}

export function getEffectiveTurnstileKeys(antibotConfig?: AntiBotConfig): {
  siteKey: string;
  secretKey: string;
} {
  return {
    siteKey:
      antibotConfig?.turnstile_site_key?.trim() ||
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
      "",
    secretKey:
      antibotConfig?.turnstile_secret_key?.trim() ||
      process.env.TURNSTILE_SECRET_KEY?.trim() ||
      "",
  };
}

export function isTurnstileConfigured(antibotConfig?: AntiBotConfig): boolean {
  const { siteKey, secretKey } = getEffectiveTurnstileKeys(antibotConfig);
  return Boolean(siteKey && secretKey);
}

/**
 * Generates a short-lived HMAC-signed anti-bot challenge token (legacy format).
 */
export function issueLocalChallenge(): LocalChallengePayload {
  const nonce = crypto.randomBytes(12).toString("hex");
  const issuedAt = Math.floor(Date.now() / 1000);
  const signature = signHmac(`turnstile-local:${nonce}:${issuedAt}`);
  return {
    mode: "local_hmac",
    nonce,
    issuedAt,
    signature,
  };
}

export function encodeLocalChallengeToken(payload: LocalChallengePayload): string {
  return `local.${payload.nonce}.${payload.issuedAt}.${payload.signature}`;
}

/**
 * Issues a server-signed Proof-of-Work challenge for interactive client verification.
 * Difficulty 2 = 2 leading hex zeros (~256 hashes, ~15-50ms in browser).
 * Difficulty 3 = 3 leading hex zeros (~4096 hashes, ~60-200ms in browser).
 */
export function issuePowChallenge(difficulty = 2): PowChallengePayload {
  const safeDifficulty = Math.max(1, Math.min(4, Math.round(difficulty)));
  const nonce = crypto.randomBytes(12).toString("hex");
  const issuedAt = Math.floor(Date.now() / 1000);
  const signature = signHmac(`antibot-pow:${nonce}:${issuedAt}:${safeDifficulty}`);
  return {
    mode: "pow_challenge",
    nonce,
    issuedAt,
    difficulty: safeDifficulty,
    signature,
  };
}

export function computePowHashHex(nonce: string, issuedAt: number, counter: string): string {
  return crypto
    .createHash("sha256")
    .update(`${nonce}:${issuedAt}:${counter}`)
    .digest("hex");
}

export function solvePowChallengeSync(challenge: PowChallengePayload): string {
  const prefix = "0".repeat(challenge.difficulty);
  for (let counter = 0; counter < 500_000; counter++) {
    const hash = computePowHashHex(challenge.nonce, challenge.issuedAt, String(counter));
    if (hash.startsWith(prefix)) {
      return `pow.${challenge.nonce}.${challenge.issuedAt}.${challenge.difficulty}.${counter}.${challenge.signature}`;
    }
  }
  throw new Error("Gagal menyelesaikan tantangan verifikasi keamanan.");
}

export async function verifyTurnstileToken(
  token: string,
  remoteIp: string,
  antibotConfig?: AntiBotConfig
): Promise<boolean> {
  if (antibotConfig && antibotConfig.enabled === false) {
    return true;
  }

  if (!token || typeof token !== "string") {
    return false;
  }

  // 1. Server-signed Proof-of-Work challenge token: pow.<nonce>.<issuedAt>.<difficulty>.<counter>.<sig>
  if (token.startsWith("pow.")) {
    const parts = token.split(".");
    if (parts.length !== 6) return false;
    const [, nonce, issuedAtStr, diffStr, counter, signature] = parts;
    const issuedAt = Number.parseInt(issuedAtStr, 10);
    const difficulty = Number.parseInt(diffStr, 10);
    if (!Number.isFinite(issuedAt) || !Number.isFinite(difficulty) || difficulty < 1 || difficulty > 4) {
      return false;
    }
    const now = Math.floor(Date.now() / 1000);
    if (now - issuedAt > 900 || issuedAt - now > 30) {
      return false;
    }
    if (!verifyHmac(`antibot-pow:${nonce}:${issuedAt}:${difficulty}`, signature)) {
      return false;
    }
    const hash = computePowHashHex(nonce, issuedAt, counter);
    return hash.startsWith("0".repeat(difficulty));
  }

  // 2. Legacy local HMAC token: local.<nonce>.<issuedAt>.<sig>
  if (token.startsWith("local.")) {
    const parts = token.split(".");
    if (parts.length !== 4) return false;
    const [, nonce, issuedAtStr, signature] = parts;
    const issuedAt = Number.parseInt(issuedAtStr, 10);
    if (!Number.isFinite(issuedAt)) return false;
    const now = Math.floor(Date.now() / 1000);
    if (now - issuedAt > 900 || issuedAt - now > 30) {
      return false;
    }
    return verifyHmac(`turnstile-local:${nonce}:${issuedAt}`, signature);
  }

  // 3. Cloudflare Turnstile official siteverify
  const { secretKey } = getEffectiveTurnstileKeys(antibotConfig);
  if (!secretKey) {
    return false;
  }

  try {
    const form = new URLSearchParams();
    form.set("secret", secretKey);
    form.set("response", token);
    if (remoteIp) form.set("remoteip", remoteIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { success?: boolean };
    return body.success === true;
  } catch {
    return false;
  }
}

import crypto from "crypto";
import { signHmac, verifyHmac } from "./crypto";

export interface LocalChallengePayload {
  mode: "local_hmac";
  nonce: string;
  issuedAt: number;
  signature: string;
}

export function isTurnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

/**
 * Generates a short-lived HMAC-signed anti-bot challenge token for local/staging mode
 * when Cloudflare Turnstile keys are not yet configured.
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

export async function verifyTurnstileToken(token: string, remoteIp: string): Promise<boolean> {
  if (!token || typeof token !== "string") {
    return false;
  }

  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (secretKey) {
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

  // Local signed challenge mode (non-production or before Turnstile keys configured)
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "local") {
    return false;
  }
  const [, nonce, issuedAtStr, signature] = parts;
  const issuedAt = Number.parseInt(issuedAtStr, 10);
  if (!Number.isFinite(issuedAt)) return false;

  const now = Math.floor(Date.now() / 1000);
  // Valid for 15 minutes and cannot be from the future
  if (now - issuedAt > 900 || issuedAt - now > 30) {
    return false;
  }
  return verifyHmac(`turnstile-local:${nonce}:${issuedAt}`, signature);
}

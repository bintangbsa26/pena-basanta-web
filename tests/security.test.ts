import { describe, expect, it } from "vitest";
import crypto from "crypto";
import {
  createSignedProofQuery,
  generateAccessToken,
  generateBookingCode,
  hashPassword,
  verifyPassword,
  verifySignedProofQuery,
} from "@/lib/security/crypto";
import { contrastRatio, validateThemeTokensContrast } from "@/lib/security/wcag";
import {
  escapeCsvCell,
  normalizeIndonesianPhone,
  parseAllowedTrailerUrl,
  sanitizePlainText,
} from "@/lib/security/sanitize";
import {
  encodeLocalChallengeToken,
  issueLocalChallenge,
  verifyTurnstileToken,
} from "@/lib/security/turnstile";
import { detectImageMagicBytes } from "@/lib/security/private-storage";
import {
  signSimulatorWebhookPayload,
  verifyPaymentWebhookSignature,
} from "@/lib/services/payment-gateway";
import { PALETTE_PRESETS } from "@/types/domain";

describe("Security primitives & WCAG contrast guards", () => {
  it("hashes and verifies passwords with scrypt + constant-time comparison", () => {
    const hash = hashPassword("PenaBasanta!2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("PenaBasanta!2026", hash)).toBe(true);
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("generates high-entropy unambiguous booking codes and 128-bit access tokens", () => {
    const seenCodes = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const code = generateBookingCode();
      expect(code).toMatch(/^PB-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
      expect(code).not.toMatch(/[0O1IL]/);
      seenCodes.add(code);
    }
    expect(seenCodes.size).toBe(100);

    const token = generateAccessToken();
    expect(token).toMatch(/^[a-f0-9]{32}$/);
  });

  it("enforces HMAC-signed 5-minute TTL on private payment proof URLs", () => {
    const proofId = "proof-uuid-123";
    const { exp, sig } = createSignedProofQuery(proofId, 300);
    expect(verifySignedProofQuery(proofId, String(exp), sig)).toBe(true);
    expect(verifySignedProofQuery("other-proof-id", String(exp), sig)).toBe(false);
    expect(verifySignedProofQuery(proofId, String(exp), sig.slice(0, -2) + "00")).toBe(false);
    expect(verifySignedProofQuery(proofId, String(Math.floor(Date.now() / 1000) - 10), sig)).toBe(false);
  });

  it("verifies all 4 built-in Nusantara palettes pass WCAG AA and rejects low-contrast custom colors", () => {
    for (const presetKey of Object.keys(PALETTE_PRESETS) as Array<keyof typeof PALETTE_PRESETS>) {
      const report = validateThemeTokensContrast({
        palette_preset: presetKey,
        motif: "parang",
        motif_intensity: "subtle",
        font_pair: "playfair_jakarta",
      });
      expect(report.valid).toBe(true);
      for (const c of report.checks) {
        expect(c.ratio).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Light grey on light cream must be blocked!
    const lowContrast = validateThemeTokensContrast({
      palette_preset: "lontar_songket",
      motif: "parang",
      motif_intensity: "subtle",
      font_pair: "playfair_jakarta",
      custom_light_accent: "#BDBDBD",
    });
    expect(lowContrast.valid).toBe(false);
    expect(contrastRatio("#1F1812", "#FAF6EE")).toBeGreaterThan(16);
  });

  it("restricts trailer embeds strictly to official YouTube and Instagram URLs", () => {
    const yt = parseAllowedTrailerUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(yt?.provider).toBe("youtube");
    expect(yt?.embedUrl).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0");

    const ytShort = parseAllowedTrailerUrl("https://youtu.be/dQw4w9WgXcQ");
    expect(ytShort?.provider).toBe("youtube");

    const ig = parseAllowedTrailerUrl("https://www.instagram.com/reel/C8AbCdEf123/");
    expect(ig?.provider).toBe("instagram");
    expect(ig?.embedUrl).toBe("https://www.instagram.com/reel/C8AbCdEf123/embed/");

    expect(parseAllowedTrailerUrl("javascript:alert(1)")).toBeNull();
    expect(parseAllowedTrailerUrl("https://evil.example.com/embed/123")).toBeNull();
    expect(parseAllowedTrailerUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
  });

  it("sanitizes XSS tags, normalizes Indonesian phone numbers, and neutralizes CSV injection", () => {
    expect(sanitizePlainText("<script>alert(1)</script>Halo — Dunia")).toBe("alert(1)Halo ,  Dunia");
    expect(normalizeIndonesianPhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("12345")).toBeNull();
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
  });

  it("verifies local HMAC Turnstile tokens and rejects forged tokens", async () => {
    const challenge = issueLocalChallenge();
    const token = encodeLocalChallengeToken(challenge);
    expect(await verifyTurnstileToken(token, "127.0.0.1")).toBe(true);
    expect(await verifyTurnstileToken("local.fake.123456.badsignature", "127.0.0.1")).toBe(false);
  });

  it("validates real image magic bytes and rejects disguised scripts", () => {
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const fakeScript = Buffer.from("<script>alert('xss')</script>");

    expect(detectImageMagicBytes(validPng)?.mimeType).toBe("image/png");
    expect(detectImageMagicBytes(validJpg)?.mimeType).toBe("image/jpeg");
    expect(detectImageMagicBytes(fakeScript)).toBeNull();
  });

  it("verifies Midtrans SHA-512 and Simulator HMAC webhook signatures", () => {
    process.env.MIDTRANS_SERVER_KEY = "test-midtrans-secret";
    const orderId = "PG-PB-1234";
    const statusCode = "200";
    const grossAmount = "70000.00";
    const expectedSig = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${process.env.MIDTRANS_SERVER_KEY}`)
      .digest("hex");

    const okMidtrans = verifyPaymentWebhookSignature(new Headers(), {
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: expectedSig,
      transaction_status: "settlement",
      fraud_status: "accept",
    });
    expect(okMidtrans?.eventStatus).toBe("PAID");

    const badMidtrans = verifyPaymentWebhookSignature(new Headers(), {
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmount,
      signature_key: "forged-signature",
      transaction_status: "settlement",
    });
    expect(badMidtrans).toBeNull();

    const simSig = signSimulatorWebhookPayload("PG-SIM-1", "PAID", 35000);
    const okSim = verifyPaymentWebhookSignature(new Headers({ "x-penbas-sim-signature": simSig }), {
      pg_reference: "PG-SIM-1",
      event_status: "PAID",
      gross_amount_idr: 35000,
    });
    expect(okSim?.eventStatus).toBe("PAID");
    delete process.env.MIDTRANS_SERVER_KEY;
  });
});

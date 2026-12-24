import { describe, expect, it } from "vitest";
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
  issuePowChallenge,
  solvePowChallengeSync,
  verifyTurnstileToken,
} from "@/lib/security/turnstile";
import { detectImageMagicBytes } from "@/lib/security/private-storage";
import {
  createPaymentGatewayInvoice,
  parseMayarInvoiceStatus,
  signSimulatorWebhookPayload,
  verifyPaymentWebhookSignature,
} from "@/lib/services/payment-gateway";
import {
  buildPlaceholderMerchantQris,
  extractRupiahAmountsFromText,
  generateDynamicQris,
  parseQrisPayload,
} from "@/lib/services/qris";
import {
  buildDefaultManualContacts,
  normalizePaymentConfig,
  resolveManualContactsForShows,
  sanitizePublicPaymentConfig,
} from "@/lib/services/payment-config";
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

  it("verifies Simulator HMAC webhook signatures", () => {
    const simSig = signSimulatorWebhookPayload("PG-SIM-1", "PAID", 35000);
    const okSim = verifyPaymentWebhookSignature(new Headers({ "x-penbas-sim-signature": simSig }), {
      pg_reference: "PG-SIM-1",
      event_status: "PAID",
      gross_amount_idr: 35000,
    });
    expect(okSim?.eventStatus).toBe("PAID");

    const badSim = verifyPaymentWebhookSignature(new Headers({ "x-penbas-sim-signature": "forged" }), {
      pg_reference: "PG-SIM-1",
      event_status: "PAID",
      gross_amount_idr: 35000,
    });
    expect(badSim).toBeNull();
  });

  it("parses EMVCo QRIS, injects exact dynamic amount with valid CRC-16, and fails over between QRIS_STATIC and QRIS_DYNAMIC", async () => {
    const baseQris = buildPlaceholderMerchantQris("PANITIA PENA BASANTA", "JAKARTA", "ID1026999999999");
    const parsedBase = parseQrisPayload(baseQris);
    expect(parsedBase.valid).toBe(true);
    expect(parsedBase.crcValid).toBe(true);
    expect(parsedBase.merchantName).toBe("PANITIA PENA BASANTA");
    expect(parsedBase.pointOfInitiation).toBe("STATIC");

    const dynamicQris = generateDynamicQris(baseQris, 70000);
    const parsedDyn = parseQrisPayload(dynamicQris);
    expect(parsedDyn.valid).toBe(true);
    expect(parsedDyn.pointOfInitiation).toBe("DYNAMIC");
    expect(parsedDyn.existingAmount).toBe(70000);

    // Failover test: MAYAR enabled WITHOUT API key + QRIS_STATIC without image -> automatically falls over to QRIS_DYNAMIC!
    const cfg = normalizePaymentConfig({
      qris_config: {
        providers_order: ["MAYAR", "QRIS_STATIC", "QRIS_DYNAMIC"],
        auto_failover_enabled: true,
        allow_manual_switch: true,
        mayar_enabled: true,
        mayar_api_key: "",
        qris_dynamic_enabled: true,
        qris_static_payload: baseQris,
        qris_static_enabled: true,
        qris_static_image_url: "",
      },
    });

    const invoice = await createPaymentGatewayInvoice({
      orderId: "ord-1",
      bookingCode: "PB-TEST-QRIS",
      accessToken: "abcdef0123456789abcdef0123456789",
      totalIdr: 70000,
      buyerName: "Pembeli QRIS",
      buyerEmail: "qris@uji.local",
      buyerPhone: "6281234567890",
      productName: "Tiket Reguler",
      paymentConfig: cfg,
    });

    expect(invoice.provider).toBe("QRIS_DYNAMIC");
    expect(invoice.paymentUrl).toContain("/bayar/qris");
    expect(invoice.qrString).toBe(dynamicQris);
  });

  it("verifies interactive PoW anti-bot challenge tokens and rejects forged solutions", async () => {
    const challenge = issuePowChallenge(2);
    const solvedToken = solvePowChallengeSync(challenge);
    expect(solvedToken.startsWith("pow.")).toBe(true);
    expect(await verifyTurnstileToken(solvedToken, "127.0.0.1")).toBe(true);

    // Tamper with signature
    const tamperedSig = solvedToken.slice(0, -2) + "ff";
    expect(await verifyTurnstileToken(tamperedSig, "127.0.0.1")).toBe(false);

    // Tamper with counter so PoW prefix fails
    const parts = solvedToken.split(".");
    parts[4] = "not-a-valid-counter-999999999";
    expect(await verifyTurnstileToken(parts.join("."), "127.0.0.1")).toBe(false);
  });

  it("splits default manual transfer narahubung 3 classes + 2 classes and strips secret keys in public config", () => {
    const fiveShows = [
      { id: "s1", className: "Kelas 11-A", title: "Lakon 1" },
      { id: "s2", className: "Kelas 11-B", title: "Lakon 2" },
      { id: "s3", className: "Kelas 11-C", title: "Lakon 3" },
      { id: "s4", className: "Kelas 11-D", title: "Lakon 4" },
      { id: "s5", className: "Kelas 11-E", title: "Lakon 5" },
    ];
    const defaults = buildDefaultManualContacts(fiveShows);
    expect(defaults.length).toBe(2);
    expect(defaults[0].assigned_show_ids).toEqual(["s1", "s2", "s3"]);
    expect(defaults[1].assigned_show_ids).toEqual(["s4", "s5"]);

    const cfg = normalizePaymentConfig(
      {
        qris_config: {
          providers_order: ["MAYAR", "QRIS_DYNAMIC", "QRIS_STATIC"],
          auto_failover_enabled: true,
          allow_manual_switch: true,
          mayar_enabled: true,
          mayar_is_production: true,
          mayar_api_key: "SUPER-SECRET-MAYAR-KEY",
          qris_dynamic_enabled: true,
          qris_auto_mutasi_enabled: true,
          qris_mutasi_secret: "SUPER-SECRET-MUTASI",
          qris_static_enabled: false,
        },
        antibot_config: {
          enabled: true,
          mode: "AUTO",
          turnstile_site_key: "0xSITEKEY",
          turnstile_secret_key: "0xSECRETKEY",
          challenge_difficulty: 2,
        },
      },
      fiveShows
    );

    const matchedClass2 = resolveManualContactsForShows(cfg, ["s2"], fiveShows);
    expect(matchedClass2.map((c) => c.id)).toEqual(["contact-a"]);

    const matchedClass5 = resolveManualContactsForShows(cfg, ["s5"], fiveShows);
    expect(matchedClass5.map((c) => c.id)).toEqual(["contact-b"]);

    const pub = sanitizePublicPaymentConfig(cfg, fiveShows);
    expect(pub.qris_config?.mayar_api_key).toBeUndefined();
    expect(pub.qris_config?.qris_mutasi_secret).toBeUndefined();
    expect(pub.antibot_config?.turnstile_secret_key).toBeUndefined();
    expect(pub.qris_config?.mayar_configured).toBe(true);
    expect(pub.qris_config?.qris_auto_mutasi_ready).toBe(true);
    expect(pub.antibot_config?.turnstile_configured).toBe(true);
  });

  it("extracts Indonesian Rupiah amounts from QRIS notification text and parses Mayar.id invoice status", () => {
    expect(
      extractRupiahAmountsFromText("GoPay Merchant: Pembayaran QRIS sebesar Rp 35.247 telah diterima")
    ).toContain(35247);
    expect(
      extractRupiahAmountsFromText("DANA Bisnis: Anda menerima Rp70.189,00 dari QRIS")
    ).toContain(70189);
    expect(
      extractRupiahAmountsFromText("BCA Mobile: Transaksi QRIS IDR 105,312.00 berhasil masuk")
    ).toContain(105312);

    expect(parseMayarInvoiceStatus({ statusCode: 200, data: { status: "paid" } })).toBe("PAID");
    expect(parseMayarInvoiceStatus({ statusCode: 200, data: { status: "unpaid" } })).toBe("PENDING");
    expect(parseMayarInvoiceStatus({ statusCode: 200, data: { status: "expired" } })).toBe("EXPIRED");
    expect(parseMayarInvoiceStatus({ statusCode: 200, data: { status: "closed" } })).toBe("FAILED");
  });
});

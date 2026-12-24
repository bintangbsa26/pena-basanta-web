import crypto from "crypto";
import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookingOrders, shows, siteSettings } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import {
  normalizeIndonesianPhone,
  sanitizeMultilineText,
  sanitizePlainText,
} from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import { diagnoseQrisProviderChain } from "@/lib/services/payment-gateway";
import {
  extractRupiahAmountsFromText,
  generateDynamicQris,
  parseQrisPayload,
} from "@/lib/services/qris";
import { matchAndSettleQrisMutasiByAmount } from "@/lib/services/ticketing";
import {
  getEffectiveTurnstileKeys,
  isTurnstileConfigured,
  issuePowChallenge,
  solvePowChallengeSync,
  verifyTurnstileToken,
} from "@/lib/security/turnstile";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

const qrisProviderEnum = z.enum(["MAYAR", "QRIS_DYNAMIC", "QRIS_STATIC"]);

const bankAccountSchema = z.object({
  id: z.string().min(1).max(60),
  bank_name: z.string().max(120),
  account_number: z.string().max(80),
  account_holder: z.string().max(140),
  note: z.string().max(240).optional().default(""),
  is_active: z.boolean().default(true),
});

const manualContactSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  role_label: z.string().max(120).default("Narahubung Konfirmasi Transfer"),
  whatsapp: z.string().max(30),
  assigned_show_ids: z.array(z.string()).default([]),
  is_default: z.boolean().default(false),
  is_active: z.boolean().default(true),
  note: z.string().max(260).optional().default(""),
});

const paymentSystemSchema = z.object({
  pg_auto_enabled: z.boolean(),
  manual_transfer_enabled: z.boolean(),
  pay_at_school_enabled: z.boolean(),
  default_payment_method: z.enum(["PG_AUTO", "MANUAL_TRANSFER", "PAY_AT_SCHOOL"]).default("PG_AUTO"),
  checkout_payment_note: z.string().max(600).optional().default(""),
  qris_expiry_minutes: z.number().int().min(5).max(180).default(20),
  manual_transfer_deadline_hours: z.number().int().min(1).max(168).default(24),
  manual_transfer_instructions: z.string().max(800).optional().default(""),
  onsite_cap_percent: z.number().int().min(0).max(100),
  onsite_max_unpaid_per_wa: z.number().int().min(1).max(5).default(1),
  onsite_deadline_note: z.string().max(400).optional().default(""),
  mdr_mode: z.enum(["BUYER_PAYS", "ORGANIZER_PAYS"]),
  mdr_percent: z.number().min(0).max(15),
  mdr_fixed_idr: z.number().int().min(0).max(50000),
  unique_code_enabled: z.boolean(),
  bank_name: z.string().max(120).optional().default(""),
  bank_account_number: z.string().max(80).optional().default(""),
  bank_account_holder: z.string().max(140).optional().default(""),
  bank_accounts: z.array(bankAccountSchema).min(1).max(10),
  manual_transfer_contacts: z.array(manualContactSchema).max(20),
  pay_at_school_info: z.string().max(600),
  show_barometer: z.boolean().optional(),
  qris_config: z.object({
    providers_order: z.array(qrisProviderEnum).min(1),
    auto_failover_enabled: z.boolean(),
    allow_manual_switch: z.boolean(),
    mayar_enabled: z.boolean().optional().default(false),
    mayar_is_production: z.boolean().optional().default(false),
    mayar_api_key: z.string().max(400).optional().default(""),
    qris_dynamic_enabled: z.boolean(),
    qris_static_payload: z.string().max(1200).optional().default(""),
    qris_merchant_name: z.string().max(120).optional().default(""),
    qris_merchant_city: z.string().max(80).optional().default(""),
    qris_nmid: z.string().max(80).optional().default(""),
    qris_auto_mutasi_enabled: z.boolean().optional().default(true),
    qris_mutasi_secret: z.string().max(120).optional().default(""),
    qris_unique_code_enabled: z.boolean().optional().default(true),
    qris_static_enabled: z.boolean(),
    qris_static_image_url: z.string().max(600).optional().default(""),
    qris_instructions: z.string().max(800).optional().default(""),
  }),
  antibot_config: z.object({
    enabled: z.boolean(),
    mode: z.enum(["AUTO", "CLOUDFLARE_TURNSTILE", "BUILTIN_CHALLENGE"]),
    turnstile_site_key: z.string().max(240).optional().default(""),
    turnstile_secret_key: z.string().max(240).optional().default(""),
    challenge_difficulty: z.number().int().min(1).max(4).default(2),
  }),
});

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();

    const [[settings], allShows, orderMethodStats] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(shows).orderBy(asc(shows.sortOrder)),
      db
        .select({
          paymentMethod: bookingOrders.paymentMethod,
          status: bookingOrders.status,
          totalOrders: sql<number>`COUNT(*)::int`,
          totalAmount: sql<number>`COALESCE(SUM(${bookingOrders.totalIdr}), 0)::int`,
        })
        .from(bookingOrders)
        .groupBy(bookingOrders.paymentMethod, bookingOrders.status),
    ]);

    const showRefs = allShows.map((s) => ({
      id: s.id,
      className: s.className,
      title: s.title,
      slug: s.slug,
    }));

    const paymentConfig = normalizePaymentConfig(settings?.paymentConfig, showRefs);
    const diagnostics = diagnoseQrisProviderChain(paymentConfig);

    return NextResponse.json({
      paymentConfig,
      shows: showRefs,
      diagnostics,
      envStatus: {
        mayarEnvKey: Boolean(process.env.MAYAR_API_KEY),
        turnstileEnvConfigured: Boolean(
          process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
        ),
      },
      stats: orderMethodStats,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = paymentSystemSchema.parse(body);

    const db = await getDb();
    const [[settings], allShows] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(shows).orderBy(asc(shows.sortOrder)),
    ]);

    if (!settings) {
      return NextResponse.json({ error: "Pengaturan situs tidak ditemukan." }, { status: 404 });
    }

    const validShowIds = new Set(allShows.map((s) => s.id));

    const cleanBankAccounts = parsed.bank_accounts.map((acc, idx) => ({
      id: sanitizePlainText(acc.id, 60) || `bank-${idx + 1}`,
      bank_name: sanitizePlainText(acc.bank_name, 120),
      account_number: sanitizePlainText(acc.account_number, 80),
      account_holder: sanitizePlainText(acc.account_holder, 140),
      note: sanitizePlainText(acc.note ?? "", 240),
      is_active: acc.is_active,
    }));
    const primaryBank = cleanBankAccounts.find((b) => b.is_active) ?? cleanBankAccounts[0];

    const cleanContacts = parsed.manual_transfer_contacts.map((c, idx) => {
      const rawWa = c.whatsapp.trim();
      const normalizedWa = rawWa ? normalizeIndonesianPhone(rawWa) ?? rawWa.replace(/[^\d]/g, "") : "";
      return {
        id: sanitizePlainText(c.id, 60) || `contact-${idx + 1}`,
        name: sanitizePlainText(c.name, 120),
        role_label: sanitizePlainText(c.role_label || "Narahubung Konfirmasi Transfer", 120),
        whatsapp: normalizedWa,
        assigned_show_ids: c.assigned_show_ids.filter((id) => validShowIds.has(id)),
        is_default: c.is_default,
        is_active: c.is_active,
        note: sanitizePlainText(c.note ?? "", 260),
      };
    });

    const rawQrisPayload = parsed.qris_config.qris_static_payload.trim();
    if (rawQrisPayload) {
      const check = parseQrisPayload(rawQrisPayload);
      if (!check.valid) {
        return NextResponse.json(
          { error: `Payload QRIS Dinamis tidak valid: ${check.error}` },
          { status: 400 }
        );
      }
    }

    const parsedQris = rawQrisPayload ? parseQrisPayload(rawQrisPayload) : null;

    const nextConfig = normalizePaymentConfig(
      {
        ...settings.paymentConfig,
        pg_auto_enabled: parsed.pg_auto_enabled,
        manual_transfer_enabled: parsed.manual_transfer_enabled,
        pay_at_school_enabled: parsed.pay_at_school_enabled,
        default_payment_method: parsed.default_payment_method,
        checkout_payment_note: sanitizeMultilineText(parsed.checkout_payment_note, 600),
        qris_expiry_minutes: parsed.qris_expiry_minutes,
        manual_transfer_deadline_hours: parsed.manual_transfer_deadline_hours,
        manual_transfer_instructions: sanitizeMultilineText(
          parsed.manual_transfer_instructions,
          800
        ),
        onsite_cap_percent: parsed.onsite_cap_percent,
        onsite_max_unpaid_per_wa: parsed.onsite_max_unpaid_per_wa,
        onsite_deadline_note: sanitizeMultilineText(parsed.onsite_deadline_note, 400),
        mdr_mode: parsed.mdr_mode,
        mdr_percent: parsed.mdr_percent,
        mdr_fixed_idr: parsed.mdr_fixed_idr,
        unique_code_enabled: parsed.unique_code_enabled,
        bank_name: primaryBank?.bank_name ?? sanitizePlainText(parsed.bank_name, 120),
        bank_account_number:
          primaryBank?.account_number ?? sanitizePlainText(parsed.bank_account_number, 80),
        bank_account_holder:
          primaryBank?.account_holder ?? sanitizePlainText(parsed.bank_account_holder, 140),
        bank_accounts: cleanBankAccounts,
        manual_transfer_contacts: cleanContacts,
        pay_at_school_info: sanitizeMultilineText(parsed.pay_at_school_info, 600),
        show_barometer:
          parsed.show_barometer !== undefined
            ? parsed.show_barometer
            : settings.paymentConfig.show_barometer,
        qris_config: {
          providers_order: parsed.qris_config.providers_order,
          auto_failover_enabled: parsed.qris_config.auto_failover_enabled,
          allow_manual_switch: parsed.qris_config.allow_manual_switch,
          mayar_enabled: parsed.qris_config.mayar_enabled,
          mayar_is_production: parsed.qris_config.mayar_is_production,
          mayar_api_key: parsed.qris_config.mayar_api_key.trim(),
          qris_dynamic_enabled: parsed.qris_config.qris_dynamic_enabled,
          qris_static_payload: rawQrisPayload,
          qris_merchant_name:
            sanitizePlainText(parsed.qris_config.qris_merchant_name, 120) ||
            parsedQris?.merchantName ||
            "PANITIA PENA BASANTA",
          qris_merchant_city:
            sanitizePlainText(parsed.qris_config.qris_merchant_city, 80) ||
            parsedQris?.merchantCity ||
            "INDONESIA",
          qris_nmid: sanitizePlainText(parsed.qris_config.qris_nmid, 80) || parsedQris?.nmid || "",
          qris_auto_mutasi_enabled: parsed.qris_config.qris_auto_mutasi_enabled,
          qris_mutasi_secret:
            parsed.qris_config.qris_mutasi_secret.trim() ||
            (parsed.qris_config.qris_auto_mutasi_enabled
              ? `qris_${crypto.randomBytes(16).toString("hex")}`
              : ""),
          qris_unique_code_enabled:
            parsed.qris_config.qris_unique_code_enabled ||
            parsed.qris_config.qris_auto_mutasi_enabled,
          qris_static_enabled: parsed.qris_config.qris_static_enabled,
          qris_static_image_url: parsed.qris_config.qris_static_image_url.trim(),
          qris_instructions: sanitizeMultilineText(parsed.qris_config.qris_instructions, 800),
        },
        antibot_config: {
          enabled: parsed.antibot_config.enabled,
          mode: parsed.antibot_config.mode,
          turnstile_site_key: parsed.antibot_config.turnstile_site_key.trim(),
          turnstile_secret_key: parsed.antibot_config.turnstile_secret_key.trim(),
          challenge_difficulty: parsed.antibot_config.challenge_difficulty,
        },
      },
      allShows.map((s) => ({ id: s.id, className: s.className, title: s.title }))
    );

    await db
      .update(siteSettings)
      .set({ paymentConfig: nextConfig, updatedAt: new Date() })
      .where(eq(siteSettings.id, settings.id));

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "UPDATE_PAYMENT_SYSTEM",
      entityType: "site_settings",
      entityId: settings.id,
      after: {
        pg_auto_enabled: nextConfig.pg_auto_enabled,
        manual_transfer_enabled: nextConfig.manual_transfer_enabled,
        pay_at_school_enabled: nextConfig.pay_at_school_enabled,
        qris_order: nextConfig.qris_config?.providers_order,
        contacts_count: nextConfig.manual_transfer_contacts?.length ?? 0,
        bank_accounts_count: nextConfig.bank_accounts?.length ?? 0,
        antibot_mode: nextConfig.antibot_config?.mode,
      },
    });

    const diagnostics = diagnoseQrisProviderChain(nextConfig);
    return NextResponse.json({
      ok: true,
      paymentConfig: nextConfig,
      diagnostics,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    await requireRole(["SUPER_ADMIN"]);
    const body = (await request.json()) as {
      action?: string;
      qrisPayload?: string;
      sampleAmount?: number;
      notificationText?: string;
    };

    if (body.action === "generate_mutasi_secret") {
      return NextResponse.json({
        ok: true,
        secret: `qris_${crypto.randomBytes(16).toString("hex")}`,
      });
    }

    if (body.action === "simulate_qris_mutasi") {
      const text = String(body.notificationText ?? "").trim();
      const amounts = extractRupiahAmountsFromText(text);
      const result = await matchAndSettleQrisMutasiByAmount(amounts, `Simulasi Admin: ${text}`);
      return NextResponse.json({
        ok: true,
        extractedAmounts: amounts,
        ...result,
      });
    }

    if (body.action === "parse_qris") {
      const parsed = parseQrisPayload(String(body.qrisPayload ?? ""));
      if (!parsed.valid) {
        return NextResponse.json({ ok: false, error: parsed.error, parsed }, { status: 400 });
      }
      const sampleAmount = Math.max(1000, Number(body.sampleAmount) || 35000);
      const dynamicSample = generateDynamicQris(String(body.qrisPayload ?? ""), sampleAmount);
      return NextResponse.json({
        ok: true,
        parsed,
        dynamicSample,
        sampleAmount,
      });
    }

    const db = await getDb();
    const [settings] = await db.select().from(siteSettings).limit(1);
    const paymentConfig = normalizePaymentConfig(settings?.paymentConfig);

    if (body.action === "test_qris") {
      const diagnostics = diagnoseQrisProviderChain(paymentConfig);
      return NextResponse.json({ ok: true, diagnostics });
    }

    if (body.action === "test_turnstile") {
      const antibot = paymentConfig.antibot_config!;
      const cfReady = isTurnstileConfigured(antibot);
      const keys = getEffectiveTurnstileKeys(antibot);
      const samplePow = issuePowChallenge(antibot.challenge_difficulty);
      const solvedToken = solvePowChallengeSync(samplePow);
      const powVerified = await verifyTurnstileToken(solvedToken, "127.0.0.1", antibot);

      return NextResponse.json({
        ok: true,
        enabled: antibot.enabled,
        mode: antibot.mode,
        cloudflareReady: cfReady,
        siteKeyPreview: keys.siteKey ? `${keys.siteKey.slice(0, 8)}…` : null,
        builtinChallengeVerified: powVerified,
        activeEngine: !antibot.enabled
          ? "Nonaktif"
          : (antibot.mode === "CLOUDFLARE_TURNSTILE" || antibot.mode === "AUTO") && cfReady
            ? "Cloudflare Turnstile (dengan cadangan Verifikasi Mandiri)"
            : "Verifikasi Keamanan Mandiri (SHA-256 + HMAC)",
      });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

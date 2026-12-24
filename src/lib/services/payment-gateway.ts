import { signHmac, verifyHmac } from "@/lib/security/crypto";
import type { PaymentConfig, QrisProviderId } from "@/types/domain";
import { normalizePaymentConfig } from "./payment-config";
import { buildPlaceholderMerchantQris, generateDynamicQris, parseQrisPayload } from "./qris";

export interface CreatePgInvoiceInput {
  orderId: string;
  bookingCode: string;
  accessToken: string;
  totalIdr: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  productName: string;
  paymentConfig?: PaymentConfig;
  preferredProvider?: QrisProviderId;
}

export interface ProviderAttemptLog {
  provider: QrisProviderId;
  ok: boolean;
  reason?: string;
}

export interface PgInvoiceResult {
  pgReference: string;
  paymentUrl: string;
  expiresAt: Date;
  provider: QrisProviderId | "SIMULATOR";
  qrString?: string;
  mayarInvoiceId?: string;
  autoVerify?: boolean;
  failoverTrail?: ProviderAttemptLog[];
}

export function getEffectiveMayarCreds(cfg: PaymentConfig) {
  const qris = cfg.qris_config!;
  const apiKey = qris.mayar_api_key?.trim() || process.env.MAYAR_API_KEY || "";
  const isProduction = qris.mayar_api_key?.trim()
    ? Boolean(qris.mayar_is_production)
    : Boolean(qris.mayar_is_production || process.env.MAYAR_IS_PRODUCTION === "true");
  const baseUrl = isProduction ? "https://api.mayar.id" : "https://api.mayar.io";
  return { apiKey, isProduction, baseUrl };
}

export function buildQrisPageSignature(pgReference: string, totalIdr: number, mode: string): string {
  return signHmac(`qris-pay:${pgReference}:${totalIdr}:${mode}`);
}

export function verifyQrisPageSignature(
  pgReference: string,
  totalIdr: number,
  mode: string,
  sig: string
): boolean {
  return verifyHmac(`qris-pay:${pgReference}:${totalIdr}:${mode}`, sig);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isDirectMutasiAutoEnabled(cfg: PaymentConfig): boolean {
  const qris = cfg.qris_config!;
  return Boolean(qris.qris_auto_mutasi_enabled && qris.qris_mutasi_secret?.trim());
}

/**
 * Mayar.id QRIS & Payment Otomatis (Akun Perorangan cukup KTP, tanpa PT/CV;
 * Sandbox gratis di web.mayar.io / Production di web.mayar.id).
 */
async function tryMayarProvider(
  input: CreatePgInvoiceInput,
  cfg: PaymentConfig,
  pgReference: string,
  expiresAt: Date,
  appUrl: string
): Promise<PgInvoiceResult> {
  const creds = getEffectiveMayarCreds(cfg);
  if (!creds.apiKey) {
    throw new Error("API Key Mayar belum dipasang.");
  }

  const normalizedMobile = input.buyerPhone.startsWith("62")
    ? `0${input.buyerPhone.slice(2)}`
    : input.buyerPhone;

  const res = await fetchWithTimeout(`${creds.baseUrl}/hl/v1/invoice/create`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: input.buyerName,
      email: input.buyerEmail,
      mobile: normalizedMobile,
      redirectUrl: `${appUrl}/tiket/${input.accessToken}`,
      description: `${input.productName} (${input.bookingCode})`,
      expiredAt: expiresAt.toISOString(),
      items: [
        {
          quantity: 1,
          rate: input.totalIdr,
          description: `${input.productName} (${input.bookingCode})`,
        },
      ],
      extraData: {
        noCustomer: pgReference,
        idProd: input.bookingCode,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Mayar gagal membuat invoice QRIS (HTTP ${res.status}).`);
  }

  const body = (await res.json()) as {
    statusCode?: number;
    data?: { id?: string; link?: string; paymentUrl?: string; expiredAt?: number | string };
  };

  const link = body.data?.link || body.data?.paymentUrl || "";
  const invoiceId = body.data?.id || "";
  if (!link || !invoiceId) {
    throw new Error("Mayar tidak mengembalikan tautan pembayaran.");
  }

  return {
    pgReference,
    paymentUrl: link,
    expiresAt,
    provider: "MAYAR",
    mayarInvoiceId: invoiceId,
    autoVerify: true,
  };
}

function tryQrisDynamicProvider(
  input: CreatePgInvoiceInput,
  cfg: PaymentConfig,
  pgReference: string,
  expiresAt: Date
): PgInvoiceResult {
  const qris = cfg.qris_config!;
  const rawPayload = qris.qris_static_payload?.trim();
  const basePayload =
    rawPayload && parseQrisPayload(rawPayload).valid
      ? rawPayload
      : buildPlaceholderMerchantQris(
          qris.qris_merchant_name || "PANITIA PENA BASANTA",
          qris.qris_merchant_city || "INDONESIA",
          qris.qris_nmid || "ID1026000000001"
        );

  const dynamicQrString = generateDynamicQris(basePayload, input.totalIdr);
  const mode = "dynamic";
  const sig = buildQrisPageSignature(pgReference, input.totalIdr, mode);

  return {
    pgReference,
    paymentUrl: `/bayar/qris?ref=${encodeURIComponent(pgReference)}&token=${encodeURIComponent(input.accessToken)}&mode=${mode}&sig=${encodeURIComponent(sig)}`,
    expiresAt,
    provider: "QRIS_DYNAMIC",
    qrString: dynamicQrString,
    autoVerify: isDirectMutasiAutoEnabled(cfg),
  };
}

function tryQrisStaticProvider(
  input: CreatePgInvoiceInput,
  cfg: PaymentConfig,
  pgReference: string,
  expiresAt: Date
): PgInvoiceResult {
  const qris = cfg.qris_config!;
  if (!qris.qris_static_image_url?.trim()) {
    throw new Error("Gambar QRIS statis belum diunggah di halaman Admin Sistem Pembayaran.");
  }

  const mode = "static";
  const sig = buildQrisPageSignature(pgReference, input.totalIdr, mode);
  return {
    pgReference,
    paymentUrl: `/bayar/qris?ref=${encodeURIComponent(pgReference)}&token=${encodeURIComponent(input.accessToken)}&mode=${mode}&sig=${encodeURIComponent(sig)}`,
    expiresAt,
    provider: "QRIS_STATIC",
    autoVerify: isDirectMutasiAutoEnabled(cfg),
  };
}

/**
 * Pure personal-account QRIS engine (zero PT/CV business KYC):
 * Walks through `providers_order` (Mayar.id -> QRIS Dinamis EMVCo -> QRIS Statis)
 * and automatically fails over if one provider is unconfigured or unreachable.
 */
export async function createPaymentGatewayInvoice(
  input: CreatePgInvoiceInput
): Promise<PgInvoiceResult> {
  const cfg = normalizePaymentConfig(input.paymentConfig);
  const qris = cfg.qris_config!;
  const expiryMinutes = cfg.qris_expiry_minutes ?? 20;
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const pgReference = `PG-${input.bookingCode}-${Date.now().toString(36).toUpperCase()}`;

  let orderedProviders: QrisProviderId[] = [...qris.providers_order];
  if (input.preferredProvider) {
    orderedProviders = [
      input.preferredProvider,
      ...orderedProviders.filter((p) => p !== input.preferredProvider),
    ];
  }

  const isProviderEnabled = (p: QrisProviderId): boolean => {
    if (input.preferredProvider && p === input.preferredProvider) return true;
    if (p === "MAYAR") return Boolean(qris.mayar_enabled || process.env.MAYAR_API_KEY);
    if (p === "QRIS_DYNAMIC") return qris.qris_dynamic_enabled;
    if (p === "QRIS_STATIC") {
      return qris.qris_static_enabled && Boolean(qris.qris_static_image_url?.trim());
    }
    return false;
  };

  const candidates = orderedProviders.filter(isProviderEnabled);
  const effectiveCandidates: QrisProviderId[] =
    candidates.length > 0 ? candidates : ["QRIS_DYNAMIC"];

  const trail: ProviderAttemptLog[] = [];

  for (const provider of effectiveCandidates) {
    try {
      const result =
        provider === "MAYAR"
          ? await tryMayarProvider(input, cfg, pgReference, expiresAt, appUrl)
          : provider === "QRIS_DYNAMIC"
            ? tryQrisDynamicProvider(input, cfg, pgReference, expiresAt)
            : tryQrisStaticProvider(input, cfg, pgReference, expiresAt);
      trail.push({ provider, ok: true });
      return { ...result, failoverTrail: trail };
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Jalur QRIS tidak siap.";
      trail.push({ provider, ok: false, reason });
      if (!qris.auto_failover_enabled) break;
    }
  }

  // Final guaranteed safety net: QRIS Dinamis EMVCo
  const fallback = tryQrisDynamicProvider(input, cfg, pgReference, expiresAt);
  trail.push({ provider: "QRIS_DYNAMIC", ok: true, reason: "Fallback otomatis aktif" });
  return { ...fallback, failoverTrail: trail };
}

/**
 * Parses Mayar GET /hl/v1/invoice/{id} status response cleanly.
 */
export function parseMayarInvoiceStatus(
  payload: unknown
): "PAID" | "EXPIRED" | "FAILED" | "PENDING" {
  if (!payload || typeof payload !== "object") return "PENDING";
  const obj = payload as { data?: { status?: string } };
  const st = String(obj.data?.status ?? "").toLowerCase().trim();
  if (st === "paid" || st === "settled" || st === "completed" || st === "success") {
    return "PAID";
  }
  if (st === "expired") {
    return "EXPIRED";
  }
  if (st === "closed" || st === "cancelled" || st === "canceled" || st === "failed") {
    return "FAILED";
  }
  return "PENDING";
}

/**
 * Actively queries Mayar.id / Mayar.io to verify whether a Mayar invoice has been paid.
 * Enables 100% automatic QRIS settlement even on localhost or without registering webhooks!
 */
export async function checkMayarInvoiceStatus(params: {
  mayarInvoiceId?: string;
  paymentConfig: PaymentConfig;
}): Promise<"PAID" | "EXPIRED" | "FAILED" | "PENDING"> {
  if (!params.mayarInvoiceId?.trim()) return "PENDING";
  const cfg = normalizePaymentConfig(params.paymentConfig);
  const creds = getEffectiveMayarCreds(cfg);
  if (!creds.apiKey) return "PENDING";

  try {
    const res = await fetchWithTimeout(
      `${creds.baseUrl}/hl/v1/invoice/${encodeURIComponent(params.mayarInvoiceId.trim())}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${creds.apiKey}`,
          Accept: "application/json",
        },
      },
      8000
    );
    if (!res.ok) return "PENDING";
    const json = (await res.json()) as unknown;
    return parseMayarInvoiceStatus(json);
  } catch {
    return "PENDING";
  }
}

/**
 * Runs a non-destructive diagnostic check on the QRIS failover chain & auto-verification engines.
 */
export function diagnoseQrisProviderChain(paymentConfig: PaymentConfig): {
  activePrimary: QrisProviderId | null;
  autoVerifyActive: boolean;
  providers: Array<{
    provider: QrisProviderId;
    enabled: boolean;
    ready: boolean;
    autoVerify: boolean;
    statusLabel: string;
    detail: string;
  }>;
} {
  const cfg = normalizePaymentConfig(paymentConfig);
  const qris = cfg.qris_config!;
  const mayar = getEffectiveMayarCreds(cfg);
  const parsedDynamic = qris.qris_static_payload?.trim()
    ? parseQrisPayload(qris.qris_static_payload.trim())
    : null;
  const mutasiReady = isDirectMutasiAutoEnabled(cfg);

  const providers = qris.providers_order.map((provider) => {
    if (provider === "MAYAR") {
      const ready = Boolean(qris.mayar_enabled && mayar.apiKey);
      return {
        provider,
        enabled: Boolean(qris.mayar_enabled),
        ready,
        autoVerify: true,
        statusLabel: !qris.mayar_enabled
          ? "Nonaktif"
          : ready
            ? `Siap (${mayar.isProduction ? "Produksi mayar.id" : "Sandbox mayar.io"} · Otomatis)`
            : "Perlu API Key Mayar",
        detail: ready
          ? "Akun perorangan Mayar aktif — QRIS otomatis lunas lewat cek status & webhook."
          : "Daftar akun personal (cukup KTP) di mayar.id / mayar.io lalu tempel API Key di bawah.",
      };
    }

    if (provider === "QRIS_DYNAMIC") {
      const hasRealPayload = Boolean(parsedDynamic?.valid);
      const ready = qris.qris_dynamic_enabled;
      return {
        provider,
        enabled: qris.qris_dynamic_enabled,
        ready,
        autoVerify: mutasiReady,
        statusLabel: !qris.qris_dynamic_enabled
          ? "Nonaktif"
          : hasRealPayload
            ? mutasiReady
              ? `Siap (${parsedDynamic!.merchantName} · Auto-Notif HP)`
              : `Siap (${parsedDynamic!.merchantName})`
            : mutasiReady
              ? "Siap (Auto-Notif HP · Unggah QRIS Asli)"
              : "Siap (Unggah Foto QRIS Panitia)",
        detail: mutasiReady
          ? "Nominal unik terkunci di QRIS & lunas otomatis saat notifikasi pembayaran masuk di HP panitia (0% biaya admin)."
          : hasRealPayload
            ? `QRIS valid (${parsedDynamic!.merchantCity || "ID"}). Aktifkan token Auto-Notif HP agar otomatis lunas.`
            : "Unggah foto QRIS pribadi/sekolah agar nominal otomatis terkunci di kode QR.",
      };
    }

    const ready = qris.qris_static_enabled && Boolean(qris.qris_static_image_url?.trim());
    return {
      provider,
      enabled: qris.qris_static_enabled,
      ready,
      autoVerify: mutasiReady,
      statusLabel: !qris.qris_static_enabled
        ? "Nonaktif"
        : ready
          ? "Siap (Gambar Cadangan)"
          : "Belum Ada Gambar",
      detail: ready
        ? "Gambar QRIS statis siap tampil sebagai cadangan otomatis."
        : "Unggah foto QRIS panitia untuk mengaktifkan cadangan QRIS statis.",
    };
  });

  const primary = providers.find((p) => p.ready) ?? null;
  return {
    activePrimary: primary?.provider ?? null,
    autoVerifyActive: Boolean(primary?.autoVerify),
    providers,
  };
}

export interface VerifiedWebhookEvent {
  pgReference: string;
  eventStatus: "PAID" | "EXPIRED" | "FAILED";
  grossAmountIdr?: number;
  provider: "MAYAR" | "QRIS_MUTASI" | "SIMULATOR";
}

/**
 * Verifies built-in simulator HMAC webhook signature (kept for sandbox/tests).
 */
export function verifyPaymentWebhookSignature(
  headers: Headers,
  body: Record<string, unknown>
): VerifiedWebhookEvent | null {
  const simSignature =
    headers.get("x-penbas-sim-signature") ??
    (typeof body.sim_signature === "string" ? body.sim_signature : "");
  if (
    simSignature &&
    typeof body.pg_reference === "string" &&
    typeof body.event_status === "string"
  ) {
    const ref = body.pg_reference;
    const status = body.event_status.toUpperCase();
    const amount = Number(body.gross_amount_idr ?? 0);
    const payload = `sim-webhook:${ref}:${status}:${amount}`;
    if (!verifyHmac(payload, simSignature)) {
      return null;
    }
    if (status !== "PAID" && status !== "EXPIRED" && status !== "FAILED") {
      return null;
    }
    return {
      pgReference: ref,
      eventStatus: status,
      grossAmountIdr: amount,
      provider: "SIMULATOR",
    };
  }

  return null;
}

export function signSimulatorWebhookPayload(
  pgReference: string,
  eventStatus: "PAID" | "EXPIRED" | "FAILED",
  grossAmountIdr: number
): string {
  return signHmac(`sim-webhook:${pgReference}:${eventStatus}:${grossAmountIdr}`);
}

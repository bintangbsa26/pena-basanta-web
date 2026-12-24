import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { safeCompareStrings } from "@/lib/security/crypto";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import { extractRupiahAmountsFromText } from "@/lib/services/qris";
import { matchAndSettleQrisMutasiByAmount } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

/**
 * Automatic QRIS Notification Webhook (0% MDR / No Gateway KYC required!).
 * Receives forwarded payment notifications from GoPay Merchant, DANA Bisnis, BCA, BRI,
 * Mandiri, or ShopeePay via MacroDroid / Tasker / Notification Forwarder app,
 * extracts the exact unique Rupiah nominal, and automatically settles the matching order.
 */
export async function POST(request: Request) {
  try {
    const db = await getDb();
    const [settings] = await db.select().from(siteSettings).limit(1);
    const cfg = normalizePaymentConfig(settings?.paymentConfig);
    const qris = cfg.qris_config!;

    if (!qris.qris_auto_mutasi_enabled || !qris.qris_mutasi_secret?.trim()) {
      return NextResponse.json(
        { error: "Auto-Verifikasi Notifikasi QRIS belum diaktifkan di Admin Sistem Pembayaran." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const contentType = request.headers.get("content-type") ?? "";
    let body: Record<string, unknown> = {};

    if (contentType.includes("application/json")) {
      body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    } else if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const form = await request.formData().catch(() => null);
      if (form) {
        for (const [k, v] of form.entries()) {
          body[k] = typeof v === "string" ? v : "";
        }
      }
    } else {
      const rawText = await request.text().catch(() => "");
      if (rawText) {
        try {
          body = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          body = { text: rawText };
        }
      }
    }

    const authHeader = request.headers.get("authorization") ?? "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const providedSecret =
      request.headers.get("x-qris-secret")?.trim() ||
      bearer ||
      String(body.secret ?? "").trim() ||
      url.searchParams.get("secret")?.trim() ||
      "";

    if (!providedSecret || !safeCompareStrings(providedSecret, qris.qris_mutasi_secret.trim())) {
      return NextResponse.json({ error: "Token rahasia Auto-Mutasi tidak valid." }, { status: 401 });
    }

    const rawPieces = [
      body.title,
      body.text,
      body.message,
      body.notification,
      body.bigText,
      body.content,
    ]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .join(" ");

    const candidates = extractRupiahAmountsFromText(rawPieces);
    if (body.amount !== undefined && body.amount !== null) {
      const explicitAmt = Math.round(Number(String(body.amount).replace(/[^\d]/g, "")));
      if (Number.isFinite(explicitAmt) && explicitAmt >= 1000) {
        candidates.unshift(explicitAmt);
      }
    }

    const result = await matchAndSettleQrisMutasiByAmount(
      candidates,
      rawPieces || `Nominal ${candidates[0] ?? 0}`
    );

    return NextResponse.json({
      ok: true,
      ...result,
      extractedAmounts: candidates,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

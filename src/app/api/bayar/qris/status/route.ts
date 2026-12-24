import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, siteSettings } from "@/db/schema";
import { safeCompareStrings } from "@/lib/security/crypto";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import { checkMayarInvoiceStatus } from "@/lib/services/payment-gateway";
import { processPaymentWebhookEvent } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Live auto-polling status endpoint for /bayar/qris and /tiket/[token].
 * 1. Checks DB status (updated immediately when Auto-Notif HP webhook or Admin ACC runs).
 * 2. If the order used Mayar.id / Mayar.io, actively queries GET /hl/v1/invoice/{id}
 *    and automatically settles the order to PAID even without configuring webhooks!
 */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const ref = (url.searchParams.get("ref") ?? "").trim();
    const token = (url.searchParams.get("token") ?? "").trim();

    if (!ref || !token) {
      return NextResponse.json({ error: "Parameter referensi tidak lengkap." }, { status: 400 });
    }

    const db = await getDb();
    const [[order], [settings]] = await Promise.all([
      db.select().from(bookingOrders).where(eq(bookingOrders.pgReference, ref)).limit(1),
      db.select().from(siteSettings).limit(1),
    ]);

    if (!order || !safeCompareStrings(order.accessToken, token)) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }

    let currentStatus = order.status;

    if (
      currentStatus === "PENDING_PG" &&
      order.entitlementSnapshot.qris_provider === "MAYAR" &&
      order.entitlementSnapshot.mayar_invoice_id
    ) {
      const paymentConfig = normalizePaymentConfig(settings?.paymentConfig);
      const mayarStatus = await checkMayarInvoiceStatus({
        mayarInvoiceId: order.entitlementSnapshot.mayar_invoice_id,
        paymentConfig,
      });

      if (mayarStatus === "PAID" || mayarStatus === "EXPIRED" || mayarStatus === "FAILED") {
        const outcome = await processPaymentWebhookEvent({
          pgReference: ref,
          eventStatus: mayarStatus,
          grossAmountIdr: order.totalIdr,
          provider: "MAYAR",
        });
        if (outcome.action === "MARKED_PAID" || outcome.action === "ALREADY_PAID") {
          currentStatus = "PAID";
        } else if (outcome.action === "CANCELLED_AND_RESTOCKED") {
          currentStatus = "CANCELLED";
        } else if (outcome.action === "LATE_PAYMENT_NEEDS_REVIEW") {
          currentStatus = "LATE_PAYMENT_NEEDS_REVIEW";
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        status: currentStatus,
        bookingCode: order.bookingCode,
        provider: order.entitlementSnapshot.qris_provider ?? "QRIS_DYNAMIC",
        autoVerify: Boolean(order.entitlementSnapshot.qris_auto_verify),
        ticketUrl: `/tiket/${order.accessToken}`,
        checkedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

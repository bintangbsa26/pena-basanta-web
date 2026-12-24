import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, siteSettings } from "@/db/schema";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import {
  checkMayarInvoiceStatus,
  verifyPaymentWebhookSignature,
} from "@/lib/services/payment-gateway";
import { processPaymentWebhookEvent } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Payload webhook tidak valid." }, { status: 400 });
    }

    const body = rawBody as Record<string, unknown>;

    // 1. Mayar.id webhook event ("payment.received") — server-verified directly via Mayar API!
    if (body.event === "payment.received" && body.data && typeof body.data === "object") {
      const data = body.data as {
        id?: string;
        productId?: string;
        extraData?: { noCustomer?: string };
      };
      const pgRef = data.extraData?.noCustomer?.trim();
      if (!pgRef) {
        return NextResponse.json({ error: "Referensi pesanan Mayar tidak ditemukan." }, { status: 400 });
      }

      const db = await getDb();
      const [[order], [settings]] = await Promise.all([
        db.select().from(bookingOrders).where(eq(bookingOrders.pgReference, pgRef)).limit(1),
        db.select().from(siteSettings).limit(1),
      ]);

      if (!order) {
        return NextResponse.json({ ok: true, outcome: "NOT_FOUND" });
      }

      const paymentConfig = normalizePaymentConfig(settings?.paymentConfig);
      const invoiceId = order.entitlementSnapshot.mayar_invoice_id || data.productId || data.id;
      const confirmedStatus = await checkMayarInvoiceStatus({
        mayarInvoiceId: invoiceId,
        paymentConfig,
      });

      if (confirmedStatus !== "PAID") {
        return NextResponse.json(
          { error: "Status pembayaran Mayar belum terkonfirmasi lunas." },
          { status: 401 }
        );
      }

      const result = await processPaymentWebhookEvent({
        pgReference: pgRef,
        eventStatus: "PAID",
        grossAmountIdr: order.totalIdr,
        provider: "MAYAR",
      });

      return NextResponse.json({
        ok: true,
        outcome: result.action,
        orderId: "orderId" in result ? result.orderId : undefined,
        bookingCode: "bookingCode" in result ? result.bookingCode : undefined,
      });
    }

    // 2. Built-in simulator HMAC webhook
    const verified = verifyPaymentWebhookSignature(request.headers, body);
    if (!verified) {
      return NextResponse.json({ error: "Signature webhook tidak valid." }, { status: 401 });
    }

    const result = await processPaymentWebhookEvent(verified);
    return NextResponse.json({
      ok: true,
      outcome: result.action,
      orderId: "orderId" in result ? result.orderId : undefined,
      bookingCode: "bookingCode" in result ? result.bookingCode : undefined,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

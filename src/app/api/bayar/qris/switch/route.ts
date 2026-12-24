import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookingOrders, siteSettings } from "@/db/schema";
import { safeCompareStrings } from "@/lib/security/crypto";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import { createPaymentGatewayInvoice } from "@/lib/services/payment-gateway";
import { calculateOrderTotals } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const switchSchema = z.object({
  pgReference: z.string().min(4),
  accessToken: z.string().min(16),
  target: z.enum(["MAYAR", "QRIS_DYNAMIC", "QRIS_STATIC", "MANUAL_TRANSFER"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { pgReference, accessToken, target } = switchSchema.parse(body);

    const db = await getDb();
    const [[order], [settings]] = await Promise.all([
      db.select().from(bookingOrders).where(eq(bookingOrders.pgReference, pgReference)).limit(1),
      db.select().from(siteSettings).limit(1),
    ]);

    if (!order || !safeCompareStrings(order.accessToken, accessToken)) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }

    if (order.status !== "PENDING_PG") {
      return NextResponse.json(
        { error: "Metode pembayaran hanya dapat diganti saat pesanan masih menunggu pembayaran." },
        { status: 409 }
      );
    }

    const paymentConfig = normalizePaymentConfig(settings?.paymentConfig);

    // Option A: Switch cleanly from QRIS/PG to Transfer Bank Manual
    if (target === "MANUAL_TRANSFER") {
      if (!paymentConfig.manual_transfer_enabled) {
        return NextResponse.json(
          { error: "Transfer Bank Manual sedang tidak aktif." },
          { status: 400 }
        );
      }

      const totals = calculateOrderTotals({
        unitPriceIdr: order.entitlementSnapshot.unit_price_idr,
        quantity: order.quantity,
        paymentMethod: "MANUAL_TRANSFER",
        paymentConfig,
      });

      await db
        .update(bookingOrders)
        .set({
          paymentMethod: "MANUAL_TRANSFER",
          status: "PENDING_MANUAL",
          feeIdr: totals.feeIdr,
          uniqueCodeIdr: totals.uniqueCodeIdr,
          totalIdr: totals.totalIdr,
          pgPaymentUrl: null,
          pgExpiresAt: null,
        })
        .where(eq(bookingOrders.id, order.id));

      return NextResponse.json({
        ok: true,
        switchedTo: "MANUAL_TRANSFER",
        redirectUrl: `/tiket/${order.accessToken}`,
      });
    }

    // Option B: Switch to another QRIS provider in the failover chain
    const invoice = await createPaymentGatewayInvoice({
      orderId: order.id,
      bookingCode: order.bookingCode,
      accessToken: order.accessToken,
      totalIdr: order.totalIdr,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      buyerPhone: order.buyerPhone,
      productName: order.entitlementSnapshot.product_name,
      paymentConfig,
      preferredProvider: target,
    });

    await db
      .update(bookingOrders)
      .set({
        pgReference: invoice.pgReference,
        pgPaymentUrl: invoice.paymentUrl,
        pgExpiresAt: invoice.expiresAt,
        entitlementSnapshot: {
          ...order.entitlementSnapshot,
          qris_provider: invoice.provider === "SIMULATOR" ? undefined : invoice.provider,
          qris_payload: invoice.qrString,
          qris_auto_verify: Boolean(invoice.autoVerify),
          mayar_invoice_id: invoice.mayarInvoiceId,
        },
      })
      .where(eq(bookingOrders.id, order.id));

    return NextResponse.json({
      ok: true,
      switchedTo: invoice.provider,
      redirectUrl: invoice.paymentUrl,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

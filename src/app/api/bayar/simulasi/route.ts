import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders } from "@/db/schema";
import { verifyHmac } from "@/lib/security/crypto";
import { processPaymentWebhookEvent } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const simSchema = z.object({
  pgReference: z.string().min(5),
  accessToken: z.string().min(16),
  sig: z.string().min(16),
  action: z.enum(["PAID", "EXPIRED"]),
});

export async function POST(request: Request) {
  try {
    const provider = (process.env.PAYMENT_GATEWAY_PROVIDER ?? "SIMULATOR").toUpperCase();
    if (provider !== "SIMULATOR" && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Simulator pembayaran nonaktif di mode produksi." }, { status: 403 });
    }

    const body = await request.json();
    const { pgReference, accessToken, sig, action } = simSchema.parse(body);

    const db = await getDb();
    const [order] = await db
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.pgReference, pgReference))
      .limit(1);

    if (!order || order.accessToken !== accessToken) {
      return NextResponse.json({ error: "Transaksi simulasi tidak ditemukan." }, { status: 404 });
    }

    if (!verifyHmac(`sim-pay:${pgReference}:${order.totalIdr}`, sig)) {
      return NextResponse.json({ error: "Tanda tangan simulasi tidak valid." }, { status: 401 });
    }

    const outcome = await processPaymentWebhookEvent({
      pgReference,
      eventStatus: action,
      grossAmountIdr: order.totalIdr,
      provider: "SIMULATOR",
    });

    return NextResponse.json({
      ok: true,
      outcome: outcome.action,
      ticketUrl: `/tiket/${order.accessToken}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

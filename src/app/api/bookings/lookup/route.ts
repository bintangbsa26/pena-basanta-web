import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { lookupBookingOrder } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const lookupSchema = z.object({
  bookingCode: z.string().trim().min(5, "Masukkan Kode Booking Anda."),
  verifier: z.string().trim().min(4, "Masukkan 4 digit terakhir WA atau alamat email Anda."),
});

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkRateLimit(`lookup:${ip}`, 20, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan pencarian. Tunggu ${rl.retryAfterSec} detik.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { bookingCode, verifier } = lookupSchema.parse(body);

    const { order, proofs } = await lookupBookingOrder(bookingCode, verifier);

    return NextResponse.json({
      ok: true,
      ticketUrl: `/tiket/${order.accessToken}`,
      order: {
        id: order.id,
        bookingCode: order.bookingCode,
        accessToken: order.accessToken,
        buyerName: order.buyerName,
        quantity: order.quantity,
        subtotalIdr: order.subtotalIdr,
        feeIdr: order.feeIdr,
        uniqueCodeIdr: order.uniqueCodeIdr,
        totalIdr: order.totalIdr,
        paymentMethod: order.paymentMethod,
        status: order.status,
        pgPaymentUrl: order.pgPaymentUrl,
        entitlementSnapshot: order.entitlementSnapshot,
        paidAt: order.paidAt,
        redeemedAt: order.redeemedAt,
        cancellationReason: order.cancellationReason,
        createdAt: order.createdAt,
      },
      proofs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

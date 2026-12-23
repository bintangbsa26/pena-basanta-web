import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { createBookingOrder } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const createBookingSchema = z.object({
  ticketProductId: z.string().uuid("Produk tiket tidak valid."),
  quantity: z.number().int().min(1, "Minimal 1 tiket.").max(5, "Maksimal 5 tiket per transaksi."),
  buyerName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(120),
  buyerPhone: z.string().trim().min(9, "Nomor WhatsApp tidak valid.").max(20),
  buyerEmail: z.string().trim().email("Format email tidak valid.").max(160),
  buyerCategory: z.enum(["SISWA", "GURU", "ORTU", "ALUMNI", "UMUM"]),
  paymentMethod: z.enum(["PG_AUTO", "MANUAL_TRANSFER", "PAY_AT_SCHOOL"]),
  supportedShowId: z.string().uuid().nullable().optional(),
  agreedRules: z.boolean(),
  turnstileToken: z.string().min(10, "Verifikasi keamanan anti-bot wajib diselesaikan."),
});

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkRateLimit(`booking:${ip}`, 15, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak permintaan pemesanan dari jaringan ini. Coba lagi dalam ${rl.retryAfterSec} detik.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createBookingSchema.parse(body);

    const turnstileOk = await verifyTurnstileToken(parsed.turnstileToken, ip);
    if (!turnstileOk) {
      return NextResponse.json(
        { error: "Verifikasi anti-bot gagal atau kedaluwarsa. Muat ulang halaman lalu coba kembali." },
        { status: 400 }
      );
    }

    const order = await createBookingOrder({
      ticketProductId: parsed.ticketProductId,
      quantity: parsed.quantity,
      buyerName: parsed.buyerName,
      buyerPhone: parsed.buyerPhone,
      buyerEmail: parsed.buyerEmail,
      buyerCategory: parsed.buyerCategory,
      paymentMethod: parsed.paymentMethod,
      supportedShowId: parsed.supportedShowId ?? null,
      agreedRules: parsed.agreedRules,
    });

    return NextResponse.json(
      {
        ok: true,
        order: {
          id: order.id,
          bookingCode: order.bookingCode,
          accessToken: order.accessToken,
          status: order.status,
          paymentMethod: order.paymentMethod,
          quantity: order.quantity,
          subtotalIdr: order.subtotalIdr,
          feeIdr: order.feeIdr,
          uniqueCodeIdr: order.uniqueCodeIdr,
          totalIdr: order.totalIdr,
          pgPaymentUrl: order.pgPaymentUrl,
          pgExpiresAt: order.pgExpiresAt,
          ticketUrl: `/tiket/${order.accessToken}`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

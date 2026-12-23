import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { teaserSubscribers } from "@/db/schema";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { normalizeIndonesianPhone } from "@/lib/security/sanitize";
import { handleApiError } from "@/lib/http";

const subscribeSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  phone: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkRateLimit(`teaser:${ip}`, 10, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = subscribeSchema.parse(body);

    let cleanPhone: string | null = null;
    if (parsed.phone && parsed.phone.length > 0) {
      cleanPhone = normalizeIndonesianPhone(parsed.phone);
      if (!cleanPhone) {
        return NextResponse.json(
          { error: "Format nomor WhatsApp tidak valid (contoh: 081234567890)." },
          { status: 400 }
        );
      }
    }

    const db = await getDb();
    await db
      .insert(teaserSubscribers)
      .values({
        email: parsed.email.toLowerCase(),
        phone: cleanPhone,
      })
      .onConflictDoUpdate({
        target: teaserSubscribers.email,
        set: { phone: cleanPhone },
      });

    return NextResponse.json({
      ok: true,
      message: "Email Anda sudah tercatat. Panitia akan memberi kabar saat penjualan tiket dibuka.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, paymentProofs } from "@/db/schema";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { savePrivatePaymentProof } from "@/lib/security/private-storage";
import { safeCompareStrings } from "@/lib/security/crypto";
import { handleApiError } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const ip = extractClientIp(request);
    const rl = await checkRateLimit(`proof:${ip}`, 10, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak unggahan. Coba lagi dalam ${rl.retryAfterSec} detik.` },
        { status: 429 }
      );
    }

    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();

    const formData = await request.formData();
    const accessToken = String(formData.get("accessToken") ?? "").trim();
    const verifier = String(formData.get("verifier") ?? "").trim();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Pilih file foto bukti transfer (PNG, JPG, atau WebP)." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const [order] = await db
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.bookingCode, normalizedCode))
      .limit(1);

    if (!order) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan atau verifikasi tidak cocok." }, { status: 404 });
    }

    // Verify ownership via accessToken OR 4-digit WA / email
    const tokenMatches = Boolean(accessToken) && safeCompareStrings(accessToken, order.accessToken);
    const verifierDigits = verifier.replace(/\D/g, "");
    const last4Matches = verifierDigits.length === 4 && order.buyerPhone.endsWith(verifierDigits);
    const emailMatches = verifier.includes("@") && verifier.toLowerCase() === order.buyerEmail.toLowerCase();

    if (!tokenMatches && !last4Matches && !emailMatches) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan atau verifikasi tidak cocok." }, { status: 403 });
    }

    const isManualPending =
      order.paymentMethod === "MANUAL_TRANSFER" && order.status === "PENDING_MANUAL";
    const isDirectQrisPending =
      order.paymentMethod === "PG_AUTO" &&
      order.status === "PENDING_PG" &&
      Boolean(order.pgPaymentUrl?.startsWith("/bayar/qris"));

    if (!isManualPending && !isDirectQrisPending) {
      return NextResponse.json(
        { error: "Bukti pembayaran hanya dapat diunggah untuk pesanan yang menunggu verifikasi." },
        { status: 409 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const saved = await savePrivatePaymentProof(Buffer.from(arrayBuf));

    const [insertedProof] = await db
      .insert(paymentProofs)
      .values({
        bookingOrderId: order.id,
        privateObjectPath: saved.relativePath,
        mimeType: saved.mimeType,
        fileSizeBytes: saved.fileSizeBytes,
        fileSha256: saved.fileSha256,
        reviewStatus: "PENDING",
      })
      .returning({
        id: paymentProofs.id,
        reviewStatus: paymentProofs.reviewStatus,
        uploadedAt: paymentProofs.uploadedAt,
      });

    return NextResponse.json(
      {
        ok: true,
        message: "Bukti pembayaran berhasil diunggah dan sedang menunggu verifikasi Admin.",
        proof: insertedProof,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error && (err.message.includes("Format file") || err.message.includes("Ukuran file"))) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}

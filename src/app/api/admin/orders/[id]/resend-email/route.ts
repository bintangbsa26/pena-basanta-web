import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, siteSettings } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { sendBookingEmail } from "@/lib/services/email";
import { formatOrderStatusLabel } from "@/lib/format";
import { handleApiError } from "@/lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    await requireRole(["SUPER_ADMIN"]);
    const { id } = await context.params;

    const db = await getDb();
    const [[order], [settings]] = await Promise.all([
      db.select().from(bookingOrders).where(eq(bookingOrders.id, id)).limit(1),
      db.select().from(siteSettings).limit(1),
    ]);

    if (!order) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const res = await sendBookingEmail({
      orderId: order.id,
      recipientEmail: order.buyerEmail,
      buyerName: order.buyerName,
      bookingCode: order.bookingCode,
      accessToken: order.accessToken,
      productName: order.entitlementSnapshot.product_name,
      quantity: order.quantity,
      totalIdr: order.totalIdr,
      statusLabel: formatOrderStatusLabel(order.status),
      eventName: settings?.eventMeta.event_name ?? "Pena Basanta",
    });

    return NextResponse.json({
      ok: true,
      emailStatus: res.status,
      message:
        res.status === "SENT"
          ? "Email E-Ticket berhasil dikirim ulang."
          : res.status === "LOG_ONLY"
            ? "Mode email lokal aktif: pengiriman tercatat di log email (aktifkan Resend/Brevo di .env untuk pengiriman nyata)."
            : `Gagal mengirim email: ${res.error ?? "Periksa konfigurasi provider email."}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

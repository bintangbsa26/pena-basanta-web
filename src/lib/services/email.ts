import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, emailLogs } from "@/db/schema";
import { formatIdr } from "@/lib/format";

export interface TicketEmailPayload {
  orderId: string;
  recipientEmail: string;
  buyerName: string;
  bookingCode: string;
  accessToken: string;
  productName: string;
  quantity: number;
  totalIdr: number;
  statusLabel: string;
  eventName: string;
}

export async function sendBookingEmail(payload: TicketEmailPayload): Promise<{
  status: "SENT" | "FAILED" | "LOG_ONLY";
  error?: string;
}> {
  const db = await getDb();
  const provider = (process.env.EMAIL_PROVIDER ?? "LOG_ONLY").toUpperCase();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const ticketUrl = `${appUrl}/tiket/${payload.accessToken}`;
  const subject = `[${payload.eventName}] Tiket ${payload.bookingCode} (${payload.statusLabel})`;

  const textBody = [
    `Halo ${payload.buyerName},`,
    "",
    `Status pesanan Anda untuk ${payload.eventName}: ${payload.statusLabel}`,
    `Kode Booking: ${payload.bookingCode}`,
    `Produk: ${payload.productName}`,
    `Jumlah: ${payload.quantity} tiket`,
    `Total: ${formatIdr(payload.totalIdr)}`,
    "",
    `Buka dan unduh E-Ticket Anda di: ${ticketUrl}`,
    "",
    "Pengingat penting: penukaran gelang di loket Hari-H wajib dilakukan sekaligus untuk seluruh tiket dalam satu kode booking, dengan mencocokkan Kode Booking dan Nama Pemesan.",
  ].join("\n");

  let deliveryStatus: "SENT" | "FAILED" | "LOG_ONLY" = "LOG_ONLY";
  let errorMessage: string | undefined;

  try {
    if (provider === "RESEND" && process.env.RESEND_API_KEY) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM ?? "Panitia Pena Basanta <tiket@penabasanta.sch.id>",
          to: [payload.recipientEmail],
          subject,
          text: textBody,
        }),
      });
      if (res.ok) {
        deliveryStatus = "SENT";
      } else {
        deliveryStatus = "FAILED";
        errorMessage = `Resend HTTP ${res.status}`;
      }
    } else if (provider === "BREVO" && process.env.BREVO_API_KEY) {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": process.env.BREVO_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: payload.eventName, email: "tiket@penabasanta.sch.id" },
          to: [{ email: payload.recipientEmail, name: payload.buyerName }],
          subject,
          textContent: textBody,
        }),
      });
      if (res.ok) {
        deliveryStatus = "SENT";
      } else {
        deliveryStatus = "FAILED";
        errorMessage = `Brevo HTTP ${res.status}`;
      }
    } else {
      deliveryStatus = "LOG_ONLY";
    }
  } catch (err) {
    deliveryStatus = "FAILED";
    errorMessage = err instanceof Error ? err.message : "Gagal mengirim email";
  }

  try {
    await db.insert(emailLogs).values({
      bookingOrderId: payload.orderId,
      recipientEmail: payload.recipientEmail,
      subject,
      provider,
      status: deliveryStatus,
      errorMessage: errorMessage ?? null,
    });

    await db
      .update(bookingOrders)
      .set({ emailDeliveryStatus: deliveryStatus })
      .where(eq(bookingOrders.id, payload.orderId));
  } catch {
    // Non-blocking audit/status write; never disrupt booking flow or test teardown
  }

  return { status: deliveryStatus, error: errorMessage };
}

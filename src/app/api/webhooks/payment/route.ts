import { NextResponse } from "next/server";
import { verifyPaymentWebhookSignature } from "@/lib/services/payment-gateway";
import { processPaymentWebhookEvent } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Payload webhook tidak valid." }, { status: 400 });
    }

    const verified = verifyPaymentWebhookSignature(
      request.headers,
      rawBody as Record<string, unknown>
    );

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

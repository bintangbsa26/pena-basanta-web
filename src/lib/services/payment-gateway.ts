import crypto from "crypto";
import { safeCompareStrings, signHmac, verifyHmac } from "@/lib/security/crypto";

export interface CreatePgInvoiceInput {
  orderId: string;
  bookingCode: string;
  accessToken: string;
  totalIdr: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  productName: string;
}

export interface PgInvoiceResult {
  pgReference: string;
  paymentUrl: string;
  expiresAt: Date;
  provider: "MIDTRANS" | "XENDIT" | "SIMULATOR";
}

export async function createPaymentGatewayInvoice(
  input: CreatePgInvoiceInput
): Promise<PgInvoiceResult> {
  const provider = (process.env.PAYMENT_GATEWAY_PROVIDER ?? "SIMULATOR").toUpperCase();
  const expiresAt = new Date(Date.now() + 20 * 60 * 1000); // 20 min expiry
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const pgReference = `PG-${input.bookingCode}-${Date.now().toString(36).toUpperCase()}`;

  if (provider === "MIDTRANS" && process.env.MIDTRANS_SERVER_KEY) {
    const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
    const endpoint = isProd
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";
    const basicAuth = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString("base64");

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: pgReference,
          gross_amount: input.totalIdr,
        },
        customer_details: {
          first_name: input.buyerName,
          email: input.buyerEmail,
          phone: input.buyerPhone,
        },
        expiry: {
          unit: "minutes",
          duration: 20,
        },
        callbacks: {
          finish: `${appUrl}/tiket/${input.accessToken}`,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Midtrans gagal membuat invoice (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { redirect_url?: string };
    return {
      pgReference,
      paymentUrl: data.redirect_url ?? `${appUrl}/tiket/${input.accessToken}`,
      expiresAt,
      provider: "MIDTRANS",
    };
  }

  if (provider === "XENDIT" && process.env.XENDIT_SECRET_KEY) {
    const basicAuth = Buffer.from(`${process.env.XENDIT_SECRET_KEY}:`).toString("base64");
    const res = await fetch("https://api.xendit.co/v2/invoices", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        external_id: pgReference,
        amount: input.totalIdr,
        payer_email: input.buyerEmail,
        description: `${input.productName} (${input.bookingCode})`,
        invoice_duration: 1200,
        success_redirect_url: `${appUrl}/tiket/${input.accessToken}`,
        failure_redirect_url: `${appUrl}/tiket/${input.accessToken}`,
      }),
    });
    if (!res.ok) {
      throw new Error(`Xendit gagal membuat invoice (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { invoice_url?: string };
    return {
      pgReference,
      paymentUrl: data.invoice_url ?? `${appUrl}/tiket/${input.accessToken}`,
      expiresAt,
      provider: "XENDIT",
    };
  }

  // Sandbox/Simulator URL with HMAC signature for local testing before KYC approval
  const simSig = signHmac(`sim-pay:${pgReference}:${input.totalIdr}`);
  return {
    pgReference,
    paymentUrl: `/bayar/simulasi?ref=${encodeURIComponent(pgReference)}&token=${encodeURIComponent(input.accessToken)}&sig=${encodeURIComponent(simSig)}`,
    expiresAt,
    provider: "SIMULATOR",
  };
}

export interface VerifiedWebhookEvent {
  pgReference: string;
  eventStatus: "PAID" | "EXPIRED" | "FAILED";
  grossAmountIdr?: number;
  provider: "MIDTRANS" | "XENDIT" | "SIMULATOR";
}

/**
 * Verifies cryptographic webhook signatures for Midtrans (SHA-512), Xendit (callback token),
 * or Simulator (HMAC-SHA256) using constant-time comparison.
 */
export function verifyPaymentWebhookSignature(
  headers: Headers,
  body: Record<string, unknown>
): VerifiedWebhookEvent | null {
  // 1. Midtrans SHA-512 signature: sha512(order_id + status_code + gross_amount + server_key)
  if (typeof body.signature_key === "string" && typeof body.order_id === "string") {
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (!serverKey) return null;
    const orderId = String(body.order_id);
    const statusCode = String(body.status_code ?? "");
    const grossAmount = String(body.gross_amount ?? "");
    const expected = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest("hex");

    if (!safeCompareStrings(expected, body.signature_key)) {
      return null;
    }

    const txStatus = String(body.transaction_status ?? "").toLowerCase();
    const fraudStatus = String(body.fraud_status ?? "accept").toLowerCase();
    let eventStatus: "PAID" | "EXPIRED" | "FAILED" = "FAILED";
    if ((txStatus === "settlement" || txStatus === "capture") && fraudStatus === "accept") {
      eventStatus = "PAID";
    } else if (txStatus === "expire") {
      eventStatus = "EXPIRED";
    } else if (txStatus === "cancel" || txStatus === "deny") {
      eventStatus = "FAILED";
    } else {
      return null; // pending / non-terminal
    }

    return {
      pgReference: orderId,
      eventStatus,
      grossAmountIdr: Math.round(Number(grossAmount) || 0),
      provider: "MIDTRANS",
    };
  }

  // 2. Xendit x-callback-token header
  const xenditHeaderToken = headers.get("x-callback-token");
  if (xenditHeaderToken && typeof body.external_id === "string") {
    const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN;
    if (!expectedToken || !safeCompareStrings(xenditHeaderToken, expectedToken)) {
      return null;
    }
    const status = String(body.status ?? "").toUpperCase();
    let eventStatus: "PAID" | "EXPIRED" | "FAILED" = "FAILED";
    if (status === "PAID" || status === "SETTLED") {
      eventStatus = "PAID";
    } else if (status === "EXPIRED") {
      eventStatus = "EXPIRED";
    } else {
      return null;
    }
    return {
      pgReference: body.external_id,
      eventStatus,
      grossAmountIdr: Math.round(Number(body.amount) || 0),
      provider: "XENDIT",
    };
  }

  // 3. Built-in Sandbox Simulator HMAC-SHA256
  const simSignature = headers.get("x-penbas-sim-signature") ?? (typeof body.sim_signature === "string" ? body.sim_signature : "");
  if (simSignature && typeof body.pg_reference === "string" && typeof body.event_status === "string") {
    const provider = (process.env.PAYMENT_GATEWAY_PROVIDER ?? "SIMULATOR").toUpperCase();
    if (provider !== "SIMULATOR" && process.env.NODE_ENV === "production") {
      return null; // Never accept simulator webhooks when live PG is active in production
    }
    const ref = body.pg_reference;
    const status = body.event_status.toUpperCase();
    const amount = Number(body.gross_amount_idr ?? 0);
    const payload = `sim-webhook:${ref}:${status}:${amount}`;
    if (!verifyHmac(payload, simSignature)) {
      return null;
    }
    if (status !== "PAID" && status !== "EXPIRED" && status !== "FAILED") {
      return null;
    }
    return {
      pgReference: ref,
      eventStatus: status,
      grossAmountIdr: amount,
      provider: "SIMULATOR",
    };
  }

  return null;
}

export function signSimulatorWebhookPayload(
  pgReference: string,
  eventStatus: "PAID" | "EXPIRED" | "FAILED",
  grossAmountIdr: number
): string {
  return signHmac(`sim-webhook:${pgReference}:${eventStatus}:${grossAmountIdr}`);
}

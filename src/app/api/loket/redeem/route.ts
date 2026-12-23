import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { redeemWristbandAtLoket } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const redeemSchema = z.object({
  orderId: z.string().uuid("ID pesanan tidak valid."),
});

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN", "LOKET_STAFF"]);
    const body = await request.json();
    const { orderId } = redeemSchema.parse(body);

    const result = await redeemWristbandAtLoket(orderId, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: `Berhasil menukar ${result.order.quantity} gelang untuk ${result.order.buyerName}.`,
      order: result.order,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

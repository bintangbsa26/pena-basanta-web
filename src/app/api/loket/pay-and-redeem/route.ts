import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { payOnsiteOrderAtLoket } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const payOnsiteSchema = z.object({
  orderId: z.string().uuid("ID pesanan tidak valid."),
  alsoRedeem: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN", "LOKET_STAFF"]);
    const body = await request.json();
    const { orderId, alsoRedeem } = payOnsiteSchema.parse(body);

    const updated = await payOnsiteOrderAtLoket(orderId, alsoRedeem, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: alsoRedeem
        ? `Pelunasan diterima dan ${updated.quantity} gelang berhasil diserahkan kepada ${updated.buyerName}.`
        : `Pelunasan diterima. Pesanan ${updated.bookingCode} kini berstatus Lunas dan siap tukar gelang di Hari-H.`,
      order: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

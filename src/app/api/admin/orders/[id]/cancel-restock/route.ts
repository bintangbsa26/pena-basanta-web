import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { cancelAndRestockOrder } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const cancelSchema = z.object({
  reason: z.string().trim().min(3, "Berikan alasan pembatalan untuk catatan audit.").max(300),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const { id } = await context.params;
    const body = await request.json();
    const { reason } = cancelSchema.parse(body);

    const updated = await cancelAndRestockOrder(id, reason, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: `Pesanan ${updated.bookingCode} dibatalkan dan ${updated.quantity} kursi dikembalikan ke kuota tersedia.`,
      order: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

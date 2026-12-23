import { NextResponse } from "next/server";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { approveManualOrder } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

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
    const updated = await approveManualOrder(id, { id: actor.id, label: actor.fullName });
    return NextResponse.json({
      ok: true,
      message: `Pembayaran ${updated.bookingCode} disetujui (Lunas).`,
      order: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { resolveLatePaymentOrder } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const resolveSchema = z.object({
  resolution: z.enum(["APPROVE_IF_AVAILABLE", "CLOSE_MANUAL_REFUND"]),
  note: z.string().trim().max(300).default(""),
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
    const { resolution, note } = resolveSchema.parse(body);

    const updated = await resolveLatePaymentOrder(id, resolution, note, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message:
        resolution === "APPROVE_IF_AVAILABLE"
          ? `Pembayaran terlambat ${updated.bookingCode} diluluskan karena kuota masih tersedia.`
          : `Kasus pembayaran terlambat ${updated.bookingCode} ditutup setelah refund manual.`,
      order: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

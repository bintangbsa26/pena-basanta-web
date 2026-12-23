import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { deleteOrderAndRestoreStock } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const deleteOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Berikan alasan penghapusan pesanan untuk catatan audit.")
    .max(300),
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
    const { reason } = deleteOrderSchema.parse(body);

    const deleted = await deleteOrderAndRestoreStock(id, reason, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: deleted.restocked
        ? `Pesanan ${deleted.bookingCode} dihapus permanen dari semua perhitungan dan ${deleted.quantity} kursi dikembalikan ke kuota tersedia.`
        : `Pesanan ${deleted.bookingCode} dihapus permanen dari semua perhitungan.`,
      deleted,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

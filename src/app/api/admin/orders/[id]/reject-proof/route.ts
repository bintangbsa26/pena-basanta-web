import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { rejectPaymentProofForReupload } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const rejectSchema = z.object({
  note: z.string().trim().min(5, "Tuliskan alasan penolakan bukti agar pembeli tahu apa yang harus diperbaiki.").max(300),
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
    const { note } = rejectSchema.parse(body);

    const result = await rejectPaymentProofForReupload(id, note, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: "Bukti transfer ditolak. Pembeli dapat mengunggah ulang bukti baru melalui halaman lacak tiket.",
      ...result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

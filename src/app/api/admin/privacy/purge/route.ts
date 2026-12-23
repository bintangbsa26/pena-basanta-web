import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { executeH30PiiPurge } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const purgeSchema = z.object({
  confirmPhrase: z.literal("HAPUS-PII-H30", {
    errorMap: () => ({ message: 'Ketik tepat "HAPUS-PII-H30" untuk mengonfirmasi pembersihan data pribadi.' }),
  }),
});

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    purgeSchema.parse(body);

    const result = await executeH30PiiPurge({
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message: `Pembersihan H+30 selesai: ${result.deletedProofsCount} file bukti transfer dihapus dan ${result.purgedOrdersCount} pesanan dianonimkan.`,
      ...result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { bulkCancelAndRestockOrders } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

const bulkCancelSchema = z.object({
  status: z.enum(["RESERVED_ONSITE", "PENDING_MANUAL", "PENDING_PG"]),
  createdBeforeIso: z.string().min(10),
  reason: z.string().trim().min(3).max(300),
});

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = bulkCancelSchema.parse(body);

    const result = await bulkCancelAndRestockOrders(parsed, {
      id: actor.id,
      label: actor.fullName,
    });

    return NextResponse.json({
      ok: true,
      message:
        result.canceledCount > 0
          ? `${result.canceledCount} pesanan dibatalkan dan ${result.restockedTickets} tiket dikembalikan ke kuota.`
          : "Tidak ada pesanan yang memenuhi kriteria filter tanggal tersebut.",
      ...result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

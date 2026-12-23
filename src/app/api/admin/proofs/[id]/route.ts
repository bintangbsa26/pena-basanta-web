import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { paymentProofs } from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { verifySignedProofQuery } from "@/lib/security/crypto";
import { readPrivatePaymentProof } from "@/lib/security/private-storage";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const { id } = await context.params;
    const url = new URL(request.url);
    const exp = url.searchParams.get("exp");
    const sig = url.searchParams.get("sig");

    if (!verifySignedProofQuery(id, exp, sig)) {
      return NextResponse.json(
        { error: "Tautan bertanda tangan tidak valid atau telah kedaluwarsa (berlaku 5 menit)." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const [proof] = await db
      .select()
      .from(paymentProofs)
      .where(eq(paymentProofs.id, id))
      .limit(1);

    if (!proof || proof.privateObjectPath === "[PURGED_H30]") {
      return NextResponse.json({ error: "File bukti transfer tidak ditemukan atau telah dihapus (H+30)." }, { status: 404 });
    }

    const buffer = await readPrivatePaymentProof(proof.privateObjectPath);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": proof.mimeType,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="bukti-${proof.id.slice(0, 8)}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

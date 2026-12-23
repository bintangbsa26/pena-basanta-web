import { NextResponse } from "next/server";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { savePublicMediaAsset } from "@/lib/security/private-storage";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const formData = await request.formData();
    const file = formData.get("file");
    const prefix = String(formData.get("prefix") ?? "media");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Pilih file gambar PNG, JPG, atau WebP." }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const saved = await savePublicMediaAsset(buf, prefix);

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "UPLOAD_PUBLIC_MEDIA",
      entityType: "media",
      entityId: saved.publicUrl,
      after: { mimeType: saved.mimeType, fileSizeBytes: saved.fileSizeBytes },
    });

    return NextResponse.json({ ok: true, ...saved }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && (err.message.includes("gambar") || err.message.includes("Ukuran"))) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}

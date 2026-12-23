import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

const phaseSchema = z.object({
  eventPhase: z.enum(["TEASER", "SALES", "SHOWDAY", "ARCHIVE"]),
});

export async function PUT(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const { eventPhase } = phaseSchema.parse(body);

    const db = await getDb();
    const [existing] = await db.select().from(siteSettings).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Pengaturan situs belum ditemukan." }, { status: 404 });
    }

    const updatedPaymentConfig = {
      ...existing.paymentConfig,
      archive_started_at:
        eventPhase === "ARCHIVE"
          ? existing.paymentConfig.archive_started_at ?? new Date().toISOString()
          : existing.paymentConfig.archive_started_at,
    };

    const [updated] = await db
      .update(siteSettings)
      .set({
        eventPhase,
        paymentConfig: updatedPaymentConfig,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, existing.id))
      .returning();

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "SWITCH_PHASE",
      entityType: "site_settings",
      entityId: existing.id,
      before: { eventPhase: existing.eventPhase },
      after: { eventPhase },
    });

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pageSections, siteSettings } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { validateThemeTokensContrast } from "@/lib/security/wcag";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();

    const [settings] = await db.select().from(siteSettings).limit(1);
    if (!settings) {
      return NextResponse.json({ error: "Pengaturan situs belum ditemukan." }, { status: 404 });
    }

    const contrastReport = validateThemeTokensContrast(settings.themeTokens);
    if (!contrastReport.valid) {
      return NextResponse.json(
        {
          error: "Publikasi diblokir: terdapat pasangan warna tema yang belum lulus kontras WCAG AA (>= 4.5:1).",
          contrastReport,
        },
        { status: 422 }
      );
    }

    const allSections = await db
      .select()
      .from(pageSections)
      .orderBy(asc(pageSections.sortOrder));

    const now = new Date();
    for (const sec of allSections) {
      await db
        .update(pageSections)
        .set({
          contentPublished: sec.contentDraft,
          updatedAt: now,
        })
        .where(eq(pageSections.id, sec.id));
    }

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "PUBLISH_CMS",
      entityType: "cms",
      entityId: settings.id,
      after: {
        publishedSectionCount: allSections.length,
        publishedAt: now.toISOString(),
      },
    });

    return NextResponse.json({
      ok: true,
      message: "Seluruh perubahan CMS dan tema Nusantara resmi dipublikasikan ke halaman depan.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

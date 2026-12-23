import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { shows } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import {
  isAllowedSafeUrl,
  parseAllowedTrailerUrl,
  sanitizeMultilineText,
  sanitizePlainText,
} from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

const updateShowSchema = z.object({
  id: z.string().uuid(),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung."),
  className: z.string().min(2).max(120),
  title: z.string().min(2).max(160),
  tagline: z.string().max(240),
  synopsisShort: z.string().max(600),
  synopsisFull: z.string().max(4000),
  posterUrl: z.string().min(1).max(400),
  trailerUrl: z.string().max(400),
  scheduleLabel: z.string().max(160),
  durationLabel: z.string().max(120),
  ageGuidance: z.string().max(80),
  regionThemeKey: z.enum(["soga", "songket", "megamendung", "zamrud", "lembayung"]),
  publishState: z.enum(["TEASER_LOCKED", "PUBLISHED"]),
  sortOrder: z.number().int().min(1).max(20),
  castAndCrew: z
    .array(
      z.object({
        role: z.string().max(80),
        name: z.string().max(120),
      })
    )
    .max(60),
  archiveMedia: z
    .object({
      recording_url: z.string().max(400),
      photos: z
        .array(
          z.object({
            url: z.string().max(400),
            caption: z.string().max(200),
          })
        )
        .max(20),
    })
    .optional(),
});

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();
    const list = await db.select().from(shows).orderBy(asc(shows.sortOrder));
    return NextResponse.json({ shows: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = updateShowSchema.parse(body);

    if (!isAllowedSafeUrl(parsed.posterUrl)) {
      return NextResponse.json({ error: "URL poster tidak valid." }, { status: 400 });
    }

    let cleanTrailerUrl = "";
    if (parsed.trailerUrl.trim().length > 0) {
      const parsedTrailer = parseAllowedTrailerUrl(parsed.trailerUrl);
      if (!parsedTrailer) {
        return NextResponse.json(
          {
            error:
              "URL trailer hanya mengizinkan domain resmi YouTube (youtube.com / youtu.be) atau Instagram (instagram.com/reel atau /p).",
          },
          { status: 400 }
        );
      }
      cleanTrailerUrl = parsedTrailer.canonicalUrl;
    }

    const db = await getDb();
    const [existing] = await db.select().from(shows).where(eq(shows.id, parsed.id)).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Pementasan tidak ditemukan." }, { status: 404 });
    }

    const cleanArchive = parsed.archiveMedia
      ? {
          recording_url:
            parsed.archiveMedia.recording_url.trim().length > 0
              ? parseAllowedTrailerUrl(parsed.archiveMedia.recording_url)?.canonicalUrl ?? ""
              : "",
          photos: parsed.archiveMedia.photos
            .filter((p) => isAllowedSafeUrl(p.url) && p.url.trim().length > 0)
            .map((p) => ({
              url: p.url.trim(),
              caption: sanitizePlainText(p.caption, 200),
            })),
        }
      : existing.archiveMedia;

    const [updated] = await db
      .update(shows)
      .set({
        slug: parsed.slug,
        className: sanitizePlainText(parsed.className, 120),
        title: sanitizePlainText(parsed.title, 160),
        tagline: sanitizePlainText(parsed.tagline, 240),
        synopsisShort: sanitizeMultilineText(parsed.synopsisShort, 600),
        synopsisFull: sanitizeMultilineText(parsed.synopsisFull, 4000),
        posterUrl: parsed.posterUrl.trim(),
        trailerUrl: cleanTrailerUrl,
        scheduleLabel: sanitizePlainText(parsed.scheduleLabel, 160),
        durationLabel: sanitizePlainText(parsed.durationLabel, 120),
        ageGuidance: sanitizePlainText(parsed.ageGuidance, 80),
        regionThemeKey: parsed.regionThemeKey,
        publishState: parsed.publishState,
        sortOrder: parsed.sortOrder,
        castAndCrew: parsed.castAndCrew
          .filter((c) => c.role.trim() || c.name.trim())
          .map((c) => ({
            role: sanitizePlainText(c.role, 80),
            name: sanitizePlainText(c.name, 120),
          })),
        archiveMedia: cleanArchive,
        updatedAt: new Date(),
      })
      .where(eq(shows.id, parsed.id))
      .returning();

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "UPDATE_SHOW",
      entityType: "show",
      entityId: updated.id,
      before: { title: existing.title, publishState: existing.publishState },
      after: { title: updated.title, publishState: updated.publishState, slug: updated.slug },
    });

    return NextResponse.json({ ok: true, show: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

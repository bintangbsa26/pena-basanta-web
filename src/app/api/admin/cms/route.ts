import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { pageSections, siteSettings } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { validateThemeTokensContrast } from "@/lib/security/wcag";
import { isAllowedSafeUrl, sanitizeMultilineText, sanitizePlainText } from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";
import type { EventMeta, SectionContent, ThemeTokens } from "@/types/domain";

export const dynamic = "force-dynamic";

const themeTokensSchema = z.object({
  palette_preset: z.enum(["lontar_songket", "keraton_soga", "pesisir_indigo", "rimba_zamrud"]),
  motif: z.enum(["parang", "songket", "megamendung", "tenun_ikat", "none"]),
  motif_intensity: z.enum(["subtle", "medium"]),
  font_pair: z.enum(["playfair_jakarta", "cormorant_jakarta", "fraunces_jakarta"]),
  custom_light_bg: z.string().optional(),
  custom_light_text: z.string().optional(),
  custom_light_accent: z.string().optional(),
  custom_light_cta_bg: z.string().optional(),
  custom_light_cta_text: z.string().optional(),
  custom_dark_bg: z.string().optional(),
  custom_dark_text: z.string().optional(),
  custom_dark_accent: z.string().optional(),
  custom_dark_cta_bg: z.string().optional(),
  custom_dark_cta_text: z.string().optional(),
});

const eventMetaSchema = z.object({
  event_name: z.string().min(2).max(100),
  school_name: z.string().min(2).max(160),
  tagline: z.string().max(300),
  event_date_label: z.string().max(160),
  event_date_iso: z.string().max(60),
  ticket_release_iso: z.string().max(60),
  open_gate_label: z.string().max(160),
  venue_name: z.string().max(160),
  venue_address: z.string().max(400),
  maps_url: z.string().max(400),
  contact_wa: z.string().max(30),
  contact_email: z.string().max(160),
  contact_ig: z.string().max(80),
  logo_url: z.string().max(400),
  hero_image_url: z.string().max(400),
  og_image_url: z.string().max(400),
});

const sectionItemSchema = z.object({
  sectionKey: z.string().min(1),
  sortOrder: z.number().int().min(0).max(50),
  isVisible: z.boolean(),
  contentDraft: z.record(z.unknown()),
});

const saveCmsDraftSchema = z.object({
  themeMode: z.enum(["LIGHT", "DARK", "USER_TOGGLE"]).optional(),
  themeTokens: themeTokensSchema.optional(),
  eventMeta: eventMetaSchema.optional(),
  sections: z.array(sectionItemSchema).optional(),
});

function sanitizeSectionContent(raw: Record<string, unknown>): SectionContent {
  const safeHref = (val: unknown, fallback: string) => {
    const str = typeof val === "string" ? val.trim() : "";
    return str && isAllowedSafeUrl(str) ? str : fallback;
  };

  const out: SectionContent = {
    heading: sanitizePlainText(String(raw.heading ?? ""), 200),
  };

  if (typeof raw.subheading === "string") {
    out.subheading = sanitizeMultilineText(raw.subheading, 600);
  }
  if (typeof raw.body === "string") {
    out.body = sanitizeMultilineText(raw.body, 2000);
  }
  if (typeof raw.scheme_note === "string") {
    out.scheme_note = sanitizeMultilineText(raw.scheme_note, 500);
  }
  if (typeof raw.teaser_note === "string") {
    out.teaser_note = sanitizeMultilineText(raw.teaser_note, 500);
  }
  if (typeof raw.secondary_heading === "string") {
    out.secondary_heading = sanitizePlainText(raw.secondary_heading, 200);
  }
  if (typeof raw.banner_image_url === "string") {
    const trimmed = raw.banner_image_url.trim();
    out.banner_image_url = trimmed && isAllowedSafeUrl(trimmed) ? trimmed : "";
  }
  if (typeof raw.countdown_label === "string") {
    out.countdown_label = sanitizePlainText(raw.countdown_label, 120);
  }
  if (typeof raw.countdown_expired_text === "string") {
    out.countdown_expired_text = sanitizePlainText(raw.countdown_expired_text, 240);
  }
  if (typeof raw.teaser_cta_label === "string") {
    out.teaser_cta_label = sanitizePlainText(raw.teaser_cta_label, 80);
  }
  if (typeof raw.teaser_secondary_cta_label === "string") {
    out.teaser_secondary_cta_label = sanitizePlainText(raw.teaser_secondary_cta_label, 80);
  }
  if (typeof raw.showday_badge_text === "string") {
    out.showday_badge_text = sanitizePlainText(raw.showday_badge_text, 160);
  }
  if (typeof raw.archive_cta_label === "string") {
    out.archive_cta_label = sanitizePlainText(raw.archive_cta_label, 80);
  }
  if (typeof raw.primary_cta_label === "string") {
    out.primary_cta_label = sanitizePlainText(raw.primary_cta_label, 80);
  }
  if (typeof raw.primary_cta_href === "string") {
    out.primary_cta_href = safeHref(raw.primary_cta_href, "/pesan");
  }
  if (typeof raw.secondary_cta_label === "string") {
    out.secondary_cta_label = sanitizePlainText(raw.secondary_cta_label, 80);
  }
  if (typeof raw.secondary_cta_href === "string") {
    out.secondary_cta_href = safeHref(raw.secondary_cta_href, "/#pementasan");
  }
  if (typeof raw.loket_title === "string") {
    out.loket_title = sanitizePlainText(raw.loket_title, 120);
  }
  if (typeof raw.loket_a_note === "string") {
    out.loket_a_note = sanitizeMultilineText(raw.loket_a_note, 400);
  }
  if (typeof raw.loket_b_note === "string") {
    out.loket_b_note = sanitizeMultilineText(raw.loket_b_note, 400);
  }
  if (typeof raw.rundown_title === "string") {
    out.rundown_title = sanitizePlainText(raw.rundown_title, 120);
  }
  if (typeof raw.rules_title === "string") {
    out.rules_title = sanitizePlainText(raw.rules_title, 120);
  }
  if (typeof raw.archive_summary_note === "string") {
    out.archive_summary_note = sanitizeMultilineText(raw.archive_summary_note, 1200);
  }
  if (typeof raw.archive_video_url === "string") {
    const trimmed = raw.archive_video_url.trim();
    out.archive_video_url = trimmed && isAllowedSafeUrl(trimmed) ? trimmed : "";
  }
  if (Array.isArray(raw.archive_photos)) {
    out.archive_photos = raw.archive_photos
      .slice(0, 12)
      .map((item: Record<string, unknown>) => {
        const u = typeof item?.url === "string" ? item.url.trim() : "";
        return {
          url: u && isAllowedSafeUrl(u) ? u : "",
          caption: sanitizePlainText(String(item?.caption ?? ""), 200),
        };
      })
      .filter((p) => p.url.length > 0);
  }
  if (Array.isArray(raw.highlights)) {
    out.highlights = raw.highlights.slice(0, 8).map((item: Record<string, unknown>) => ({
      title: sanitizePlainText(String(item?.title ?? ""), 120),
      description: sanitizeMultilineText(String(item?.description ?? ""), 400),
    }));
  }
  if (Array.isArray(raw.rules)) {
    out.rules = raw.rules.slice(0, 12).map((item: Record<string, unknown>) => ({
      title: sanitizePlainText(String(item?.title ?? ""), 140),
      detail: sanitizeMultilineText(String(item?.detail ?? ""), 500),
    }));
  }
  if (Array.isArray(raw.rundown)) {
    out.rundown = raw.rundown.slice(0, 20).map((item: Record<string, unknown>) => ({
      time: sanitizePlainText(String(item?.time ?? ""), 60),
      activity: sanitizePlainText(String(item?.activity ?? ""), 200),
    }));
  }
  if (Array.isArray(raw.faqs)) {
    out.faqs = raw.faqs.slice(0, 15).map((item: Record<string, unknown>) => ({
      question: sanitizePlainText(String(item?.question ?? ""), 240),
      answer: sanitizeMultilineText(String(item?.answer ?? ""), 1000),
    }));
  }
  return out;
}

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();
    const [settingsRows, sections] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(pageSections).orderBy(asc(pageSections.sortOrder)),
    ]);

    const settings = settingsRows[0];
    const contrastReport = settings ? validateThemeTokensContrast(settings.themeTokens) : null;

    return NextResponse.json({
      settings,
      sections,
      contrastReport,
    });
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
    const parsed = saveCmsDraftSchema.parse(body);

    const db = await getDb();
    const [existing] = await db.select().from(siteSettings).limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Pengaturan situs belum ditemukan." }, { status: 404 });
    }

    let nextTokens: ThemeTokens = existing.themeTokens;
    if (parsed.themeTokens) {
      const check = validateThemeTokensContrast(parsed.themeTokens);
      if (!check.valid) {
        const failed = check.checks.filter((c) => !c.pass);
        return NextResponse.json(
          {
            error: `Palet warna melanggar kontras WCAG AA (< 4.5:1): ${failed
              .map((f) => `${f.label} (${f.ratio}:1)`)
              .join(", ")}`,
            contrastReport: check,
          },
          { status: 422 }
        );
      }
      nextTokens = parsed.themeTokens;
    }

    let nextMeta: EventMeta = existing.eventMeta;
    if (parsed.eventMeta) {
      const m = parsed.eventMeta;
      if (
        !isAllowedSafeUrl(m.maps_url) ||
        !isAllowedSafeUrl(m.logo_url) ||
        !isAllowedSafeUrl(m.hero_image_url) ||
        !isAllowedSafeUrl(m.og_image_url)
      ) {
        return NextResponse.json(
          { error: "URL gambar atau tautan Maps harus berupa path internal (/) atau https://." },
          { status: 400 }
        );
      }
      nextMeta = {
        event_name: sanitizePlainText(m.event_name, 100),
        school_name: sanitizePlainText(m.school_name, 160),
        tagline: sanitizePlainText(m.tagline, 300),
        event_date_label: sanitizePlainText(m.event_date_label, 160),
        event_date_iso: sanitizePlainText(m.event_date_iso, 60),
        ticket_release_iso: sanitizePlainText(m.ticket_release_iso, 60),
        open_gate_label: sanitizePlainText(m.open_gate_label, 160),
        venue_name: sanitizePlainText(m.venue_name, 160),
        venue_address: sanitizeMultilineText(m.venue_address, 400),
        maps_url: m.maps_url.trim(),
        contact_wa: sanitizePlainText(m.contact_wa, 30),
        contact_email: sanitizePlainText(m.contact_email, 160),
        contact_ig: sanitizePlainText(m.contact_ig, 80),
        logo_url: m.logo_url.trim(),
        hero_image_url: m.hero_image_url.trim() || "/artwork/hero-stage.svg",
        og_image_url: m.og_image_url.trim() || "/artwork/hero-stage.svg",
      };
    }

    await db
      .update(siteSettings)
      .set({
        themeMode: parsed.themeMode ?? existing.themeMode,
        themeTokens: nextTokens,
        eventMeta: nextMeta,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, existing.id));

    if (parsed.sections && parsed.sections.length > 0) {
      for (const sec of parsed.sections) {
        const cleanContent = sanitizeSectionContent(sec.contentDraft);
        await db
          .update(pageSections)
          .set({
            sortOrder: sec.sortOrder,
            isVisible: sec.isVisible,
            contentDraft: cleanContent,
            updatedAt: new Date(),
          })
          .where(eq(pageSections.sectionKey, sec.sectionKey));
      }
    }

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "SAVE_CMS_DRAFT",
      entityType: "cms",
      entityId: existing.id,
      after: {
        themeMode: parsed.themeMode ?? existing.themeMode,
        palette: nextTokens.palette_preset,
        motif: nextTokens.motif,
        updatedSections: parsed.sections?.map((s) => s.sectionKey) ?? [],
      },
    });

    return NextResponse.json({
      ok: true,
      message: "Draft CMS berhasil disimpan. Cek Pratinjau lalu klik Publikasikan agar tampil di halaman depan.",
      contrastReport: validateThemeTokensContrast(nextTokens),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

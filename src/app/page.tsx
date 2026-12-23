import React from "react";
import Link from "next/link";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { getSessionUser } from "@/lib/security/auth";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { LandingStageClient } from "@/components/public/LandingStageClient";
import { AlertTriGlyph } from "@/components/icons/StageIcons";
import { normalizeNeutralTagline } from "@/lib/client/show-display";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string; kelas?: string }>;
}) {
  const sp = await searchParams;
  let previewDraft = false;
  if (sp.preview === "draft") {
    const user = await getSessionUser();
    if (user?.role === "SUPER_ADMIN") {
      previewDraft = true;
    }
  }

  let bundle: Awaited<ReturnType<typeof getPublicSiteBundle>>;
  try {
    bundle = await getPublicSiteBundle({ previewDraft });
  } catch {
    return (
      <div className="min-h-screen flex flex-col">
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-16 text-center"
        >
          <div
            role="alert"
            className="w-full rounded border-2 p-8"
            style={{
              backgroundColor: "var(--pb-danger-bg)",
              borderColor: "var(--pb-danger)",
              color: "var(--pb-danger)",
            }}
          >
            <AlertTriGlyph className="mx-auto h-8 w-8" />
            <h1 className="mt-3 font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
              Data festival sedang tidak dapat dimuat
            </h1>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--pb-text)" }}>
              Sambungan ke layanan data Pena Basanta sedang terganggu. Muat ulang halaman ini atau periksa kembali beberapa saat lagi.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/" className="pb-btn-primary text-sm no-underline">
                Muat Ulang Halaman
              </Link>
              <Link href="/lacak" className="pb-btn-secondary text-sm no-underline">
                Cek Status Booking
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const { settings, sections, shows, barometer, verifiedStats } = bundle;
  const { eventPhase, eventMeta, themeTokens, paymentConfig } = settings;

  const ARCHIVE_HIDDEN_KEYS = new Set(["about", "info", "faq", "teaser_reminder"]);

  const orderedSections = [...sections]
    .filter((s) => {
      if (!s.isVisible) return false;
      if (eventPhase === "ARCHIVE" && ARCHIVE_HIDDEN_KEYS.has(s.sectionKey)) return false;
      return true;
    })
    .sort((a, b) => {
      if (eventPhase === "SHOWDAY") {
        const score = (key: string, order: number) =>
          key === "hero" ? -20 : key === "info" ? -10 : order;
        return score(a.sectionKey, a.sortOrder) - score(b.sectionKey, b.sortOrder);
      }
      if (eventPhase === "ARCHIVE") {
        const score = (key: string, order: number) =>
          key === "hero" ? -30 : key === "archive" ? -20 : key === "posters" ? -10 : order;
        return score(a.sectionKey, a.sortOrder) - score(b.sectionKey, b.sortOrder);
      }
      return a.sortOrder - b.sortOrder;
    });

  const activeSchemeDescription =
    verifiedStats.activeSkuTypes.length === 0
      ? "Skema tiket sedang disiapkan oleh panitia di Panel Admin."
      : verifiedStats.activeSkuTypes.includes("ALL_ACCESS") && verifiedStats.activeSkuTypes.length === 1
        ? "Skema aktif saat ini: 1 tiket kursi bebas berlaku untuk menyaksikan seluruh rangkaian 5 pementasan."
        : "Skema aktif saat ini mencakup pilihan tiket per sesi, paket bundling, atau akses rangkaian sesuai daftar di halaman Pesan Tiket.";

  return (
    <div className="min-h-screen flex flex-col">
      {previewDraft ? (
        <div
          className="px-4 py-2 text-center text-xs font-semibold"
          style={{
            backgroundColor: "var(--pb-warning-bg)",
            color: "var(--pb-warning)",
            borderBottom: "1px solid var(--pb-warning)",
          }}
        >
          Mode Pratinjau Draft CMS (Hanya terlihat oleh Super Admin). Perubahan belum tayang ke publik sebelum Anda menekan Publikasikan.
        </div>
      ) : null}

      <SiteHeader eventMeta={eventMeta} eventPhase={eventPhase} />

      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingStageClient
          eventPhase={eventPhase}
          eventMeta={eventMeta}
          themeTokens={themeTokens}
          paymentConfig={paymentConfig}
          sections={orderedSections}
          shows={shows.map((s) => ({
            id: s.id,
            slug: s.slug,
            className: s.className,
            title: s.title,
            tagline: normalizeNeutralTagline(s.tagline),
            synopsisShort: s.synopsisShort,
            posterUrl: s.posterUrl,
            trailerUrl: s.trailerUrl,
            scheduleLabel: s.scheduleLabel,
            durationLabel: s.durationLabel,
            regionThemeKey: s.regionThemeKey,
            publishState: s.publishState,
          }))}
          barometer={barometer}
          verifiedStats={{
            totalPaidTickets: verifiedStats.totalPaidTickets,
            totalRedeemedTickets: verifiedStats.totalRedeemedTickets,
            totalCapacity: verifiedStats.totalCapacity,
          }}
          activeSchemeDescription={activeSchemeDescription}
          initialClassFilter={sp.kelas ?? "ALL"}
        />
      </main>

      <SiteFooter eventMeta={eventMeta} eventPhase={eventPhase} themeTokens={themeTokens} />
    </div>
  );
}

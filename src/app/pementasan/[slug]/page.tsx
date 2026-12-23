import React from "react";
import { notFound } from "next/navigation";
import { getShowBySlug } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { ShowDetailClient } from "@/components/public/ShowDetailClient";
import { normalizeNeutralTagline } from "@/lib/client/show-display";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { show } = await getShowBySlug(slug);
  if (!show) return { title: "Pementasan Tidak Ditemukan" };
  return {
    title: `${show.title} (${show.className})`,
    description: show.synopsisShort,
  };
}

export default async function ShowDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { show, otherShows, settings } = await getShowBySlug(slug);

  if (!show || !settings) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <ShowDetailClient
            show={{
              id: show.id,
              slug: show.slug,
              className: show.className,
              title: show.title,
              tagline: normalizeNeutralTagline(show.tagline),
              synopsisFull: show.synopsisFull,
              posterUrl: show.posterUrl,
              trailerUrl: show.trailerUrl,
              scheduleLabel: show.scheduleLabel,
              durationLabel: show.durationLabel,
              ageGuidance: show.ageGuidance,
              castAndCrew: show.castAndCrew,
              regionThemeKey: show.regionThemeKey,
              archiveMedia: show.archiveMedia,
            }}
            otherShows={otherShows.map((o) => ({
              id: o.id,
              slug: o.slug,
              className: o.className,
              title: o.title,
              posterUrl: o.posterUrl,
              regionThemeKey: o.regionThemeKey,
            }))}
            eventPhase={settings.eventPhase}
            themeTokens={settings.themeTokens}
          />
        </EditorialPageFrame>
      </main>
      <SiteFooter
        eventMeta={settings.eventMeta}
        eventPhase={settings.eventPhase}
        themeTokens={settings.themeTokens}
      />
    </div>
  );
}
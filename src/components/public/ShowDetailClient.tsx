"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { m } from "motion/react";
import {
  CornerFiligree,
  EditorialSectionHeader,
  FourCornerFiligrees,
} from "@/components/nusantara/NusantaraOrnaments";
import { NusantaraMotifDivider } from "@/components/nusantara/NusantaraMotif";
import {
  CLASS_FRAME_ACCENTS,
  normalizeNeutralTagline,
} from "@/lib/client/show-display";
import { TrailerFacade } from "@/components/media/TrailerFacade";
import { OrnatePosterFrame } from "@/components/media/ThemeAwareMedia";
import { useSmoothScroll } from "@/components/motion/MotionSmoothProvider";
import {
  MagneticStageWrap,
  useNusantaraScrollScene,
} from "@/components/motion/NusantaraStageMotion";
import { TicketGlyph } from "@/components/icons/StageIcons";
import type {
  ArchiveMedia,
  CastCrewMember,
  EventPhase,
  RegionThemeKey,
  ThemeTokens,
} from "@/types/domain";

interface ShowDetailItem {
  id: string;
  slug: string;
  className: string;
  title: string;
  tagline: string;
  synopsisFull: string;
  posterUrl: string;
  trailerUrl: string;
  scheduleLabel: string;
  durationLabel: string;
  ageGuidance: string;
  castAndCrew: CastCrewMember[];
  regionThemeKey: RegionThemeKey;
  archiveMedia: ArchiveMedia;
}

interface OtherShowItem {
  id: string;
  slug: string;
  className: string;
  title: string;
  posterUrl: string;
  regionThemeKey: RegionThemeKey;
}

export function ShowDetailClient({
  show,
  otherShows,
  eventPhase,
  themeTokens = {
    palette_preset: "lontar_songket",
    motif: "parang",
    motif_intensity: "subtle",
    font_pair: "playfair_jakarta",
  },
}: {
  show: ShowDetailItem;
  otherShows: OtherShowItem[];
  eventPhase: EventPhase;
  themeTokens?: ThemeTokens;
}) {
  const detailRef = useRef<HTMLDivElement>(null);
  const { scrollTo } = useSmoothScroll();
  const frameAccent =
    CLASS_FRAME_ACCENTS[show.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga;

  useNusantaraScrollScene(detailRef, [show.id]);

  return (
    <div ref={detailRef}>
      {/* Editorial Header Shell tinted strictly by class UI frame accent (poster inside remains 100% clean) */}
      <div
        className="pb-kawung-backdrop relative border-b-2"
        style={{
          backgroundColor: frameAccent.soft,
          borderColor: frameAccent.accent,
        }}
      >
        <div
          aria-hidden="true"
          className="h-2 w-full"
          style={{ backgroundColor: frameAccent.accent }}
        />
        <FourCornerFiligrees color={frameAccent.accent} sizeClass="h-11 w-11 opacity-60" />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-12">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm">
            <Link
              href="/"
              className="inline-flex min-h-[36px] items-center font-medium underline underline-offset-4"
              style={{ color: "var(--pb-muted)" }}
            >
              Beranda
            </Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <Link
              href="/#etalase-pementasan"
              className="inline-flex min-h-[36px] items-center font-medium underline underline-offset-4"
              style={{ color: "var(--pb-muted)" }}
            >
              5 Pementasan
            </Link>
            <span className="mx-2" aria-hidden="true">/</span>
            <span className="font-bold" style={{ color: frameAccent.accent }}>
              {show.className}
            </span>
          </nav>

          {eventPhase === "SHOWDAY" ? (
            <div
              role="status"
              className="mb-6 rounded border-2 px-4 py-3 text-sm font-bold"
              style={{
                backgroundColor: "var(--pb-bg)",
                borderColor: frameAccent.accent,
                color: frameAccent.accent,
              }}
            >
              Digital Playbill Hari-H: {show.scheduleLabel} · Durasi {show.durationLabel}
            </div>
          ) : null}

          <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Class poster inside the user's carved antique gold & turquoise baroque frame */}
            <div className="lg:col-span-4">
              <OrnatePosterFrame
                posterUrl={show.posterUrl}
                alt={`Poster resmi ${show.title} oleh ${show.className}`}
                regionThemeKey={show.regionThemeKey}
                priority
                overlayLabel={{ className: show.className, title: show.title }}
                className="max-w-[300px]"
              />
            </div>

            {/* Meta & CTA */}
            <m.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              className="pb-glass-panel rounded-2xl p-6 sm:p-7 lg:col-span-8"
            >
              <span
                className="inline-flex items-center gap-2 rounded border px-3 py-1 text-xs font-bold"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: frameAccent.accent,
                  color: frameAccent.accent,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rotate-45"
                  style={{ backgroundColor: frameAccent.accent }}
                />
                <span>{show.className}</span>
              </span>

              <h1
                className="mt-3 font-display text-4xl font-bold leading-tight sm:text-5xl"
                style={{ color: "var(--pb-text)" }}
              >
                {show.title}
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                {normalizeNeutralTagline(show.tagline)}
              </p>

              <dl
                className="mt-6 grid gap-4 rounded border p-4 sm:grid-cols-3"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: "var(--pb-hairline)",
                }}
              >
                <div>
                  <dt className="text-xs font-bold" style={{ color: frameAccent.accent }}>
                    Jadwal / Urutan Tampil
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">{show.scheduleLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold" style={{ color: frameAccent.accent }}>
                    Estimasi Durasi
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">{show.durationLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs font-bold" style={{ color: frameAccent.accent }}>
                    Klasifikasi Penonton
                  </dt>
                  <dd className="mt-1 text-sm font-semibold">{show.ageGuidance}</dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {eventPhase === "SALES" || eventPhase === "SHOWDAY" ? (
                  <MagneticStageWrap>
                    <Link
                      href={`/pesan?kelas=${encodeURIComponent(show.slug)}`}
                      className="pb-btn-primary text-sm no-underline sm:text-base"
                    >
                      <TicketGlyph className="h-5 w-5" />
                      <span>Pesan Tiket untuk Dukung {show.className}</span>
                    </Link>
                  </MagneticStageWrap>
                ) : eventPhase === "TEASER" ? (
                  <Link href="/#pengingat" className="pb-btn-primary text-sm no-underline">
                    Daftar Pengingat Rilis Tiket
                  </Link>
                ) : null}

                <button
                  type="button"
                  onClick={() => scrollTo("trailer")}
                  className="pb-btn-secondary text-sm"
                >
                  Tonton Trailer
                </button>
              </div>
            </m.div>
          </div>
        </div>

        {/* Website-theme Batik motif border tinted to class UI accent */}
        <NusantaraMotifDivider
          pattern={themeTokens.motif}
          intensity={themeTokens.motif_intensity}
          color={frameAccent.accent}
          colorful={false}
        />
      </div>

      {/* Synopsis + Trailer + Digital Playbill */}
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-7">
            <section data-gsap-reveal aria-labelledby="sinopsis-heading">
              <h2
                id="sinopsis-heading"
                className="font-display text-2xl font-bold sm:text-3xl"
                style={{ color: "var(--pb-text)" }}
              >
                Sinopsis &amp; Latar Cerita
              </h2>
              <div
                className="mt-4 max-w-[68ch] space-y-4 whitespace-pre-line text-base leading-relaxed"
                style={{ color: "var(--pb-text)" }}
              >
                {show.synopsisFull}
              </div>
            </section>

            <section data-gsap-reveal id="trailer" aria-labelledby="trailer-heading">
              <h2
                id="trailer-heading"
                className="mb-4 font-display text-2xl font-bold sm:text-3xl"
                style={{ color: "var(--pb-text)" }}
              >
                Cuplikan Trailer
              </h2>
              <TrailerFacade
                trailerUrl={show.trailerUrl}
                showTitle={show.title}
                posterUrl={show.posterUrl}
              />
            </section>

            {eventPhase === "ARCHIVE" ||
            show.archiveMedia.photos.length > 0 ||
            show.archiveMedia.recording_url ? (
              <section data-gsap-reveal aria-labelledby="arsip-kelas-heading">
                <h2
                  id="arsip-kelas-heading"
                  className="mb-4 font-display text-2xl font-bold"
                  style={{ color: "var(--pb-text)" }}
                >
                  Dokumentasi &amp; Rekaman Pementasan
                </h2>
                {show.archiveMedia.recording_url ? (
                  <div className="mb-6">
                    <TrailerFacade
                      trailerUrl={show.archiveMedia.recording_url}
                      showTitle={`Rekaman ${show.title}`}
                      posterUrl={show.posterUrl}
                    />
                  </div>
                ) : null}
                {show.archiveMedia.photos.length > 0 ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {show.archiveMedia.photos.map((photo, i) => (
                      <figure
                        key={i}
                        className="overflow-hidden rounded border"
                        style={{ borderColor: "var(--pb-hairline)" }}
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || `Dokumentasi ${show.title}`}
                          width={640}
                          height={420}
                          loading="lazy"
                          className="aspect-[3/2] w-full object-cover"
                        />
                        {photo.caption ? (
                          <figcaption className="p-2.5 text-xs" style={{ color: "var(--pb-muted)" }}>
                            {photo.caption}
                          </figcaption>
                        ) : null}
                      </figure>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm" style={{ color: "var(--pb-muted)" }}>
                    Foto dokumentasi pementasan belum diunggah oleh panitia.
                  </p>
                )}
              </section>
            ) : null}
          </div>

          <aside className="lg:col-span-5">
            <div
              data-gsap-reveal
              className="pb-glass-panel relative overflow-hidden rounded-2xl"
              style={{
                borderColor: frameAccent.accent,
              }}
            >
              <div
                aria-hidden="true"
                className="h-1.5 w-full"
                style={{ backgroundColor: frameAccent.accent }}
              />
              <div className="relative p-6">
                <CornerFiligree position="br" color={frameAccent.accent} className="h-9 w-9 opacity-50" />
                <h2 className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                  Daftar Pemeran &amp; Kru Produksi
                </h2>
                <p className="mt-1 text-xs font-semibold" style={{ color: frameAccent.accent }}>
                  Digital Playbill · {show.className}
                </p>

                {show.castAndCrew.length === 0 ? (
                  <p className="mt-4 text-sm" style={{ color: "var(--pb-muted)" }}>
                    Daftar pemeran dan kru belum dimasukkan di Panel Admin.
                  </p>
                ) : (
                  <dl
                    className="mt-4 divide-y border-t"
                    style={{ borderColor: "var(--pb-border-subtle)" }}
                  >
                    {show.castAndCrew.map((member, idx) => (
                      <div key={idx} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                        <dt className="font-medium" style={{ color: "var(--pb-muted)" }}>
                          {member.role}
                        </dt>
                        <dd className="text-right font-bold" style={{ color: "var(--pb-text)" }}>
                          {member.name}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Navigation Strip to Other 4 Shows */}
        <section
          aria-labelledby="lainnya-heading"
          className="mt-14 border-t pt-12"
          style={{ borderColor: "var(--pb-hairline)" }}
        >
          <EditorialSectionHeader
            id="lainnya-heading"
            title="4 Pementasan Kelas Lainnya"
            accentColor={frameAccent.accent}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {otherShows.map((other) => {
              const otherAccent =
                CLASS_FRAME_ACCENTS[other.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga;
              return (
                <Link
                  key={other.id}
                  href={`/pementasan/${other.slug}`}
                  data-gsap-reveal
                  className="pb-poster-card pb-glass-card flex items-center gap-3 rounded-2xl p-3 no-underline"
                  style={{
                    borderColor: otherAccent.accent,
                  }}
                >
                  <div className="w-16 shrink-0">
                    <OrnatePosterFrame
                      posterUrl={other.posterUrl}
                      alt={`Poster ${other.title}`}
                      regionThemeKey={other.regionThemeKey}
                      compact
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold" style={{ color: otherAccent.accent }}>
                      {other.className}
                    </p>
                    <p className="mt-0.5 line-clamp-2 font-display text-sm font-bold" style={{ color: "var(--pb-text)" }}>
                      {other.title}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

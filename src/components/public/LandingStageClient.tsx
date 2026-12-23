"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import {
  ColorfulBatikRibbon,
  CornerFiligree,
  EditorialPageFrame,
  EditorialSectionHeader,
  FourCornerFiligrees,
  HeritageCircularMedallion,
  SectionSeamOrnaments,
} from "@/components/nusantara/NusantaraOrnaments";
import {
  OrnatePosterFrame,
  ThemeAwareImage,
} from "@/components/media/ThemeAwareMedia";
import { TrailerFacade } from "@/components/media/TrailerFacade";
import {
  QuickPreviewModal,
  type PreviewShowItem,
} from "@/components/checkout/QuickPreviewModal";
import {
  CLASS_FRAME_ACCENTS,
  normalizeNeutralTagline,
  resolveHeroBannerPair,
} from "@/lib/client/show-display";
import { TeaserReminderForm } from "@/components/public/TeaserReminderForm";
import { useSmoothScroll } from "@/components/motion/MotionSmoothProvider";
import {
  useNusantaraScrollScene,
  useStageHeroGsap,
} from "@/components/motion/NusantaraStageMotion";
import {
  CheckSealGlyph,
  ChevronGlyph,
  MapPinGlyph,
  PlayGlyph,
  TicketGlyph,
} from "@/components/icons/StageIcons";
import type {
  EventMeta,
  EventPhase,
  PaymentConfig,
  RegionThemeKey,
  SectionContent,
  ShowPublishState,
  ThemeTokens,
} from "@/types/domain";

export interface LandingShowCard {
  id: string;
  slug: string;
  className: string;
  title: string;
  tagline: string;
  synopsisShort: string;
  posterUrl: string;
  trailerUrl: string;
  scheduleLabel: string;
  durationLabel: string;
  regionThemeKey: RegionThemeKey;
  publishState: ShowPublishState;
}

export interface LandingSection {
  sectionKey: string;
  sortOrder: number;
  isVisible: boolean;
  content: SectionContent;
}

export interface BarometerRow {
  showId: string;
  slug: string;
  className: string;
  title: string;
  regionThemeKey: RegionThemeKey;
  paidTickets: number;
}

interface LandingStageClientProps {
  eventPhase: EventPhase;
  eventMeta: EventMeta;
  themeTokens: ThemeTokens;
  paymentConfig: PaymentConfig;
  sections: LandingSection[];
  shows: LandingShowCard[];
  barometer: BarometerRow[];
  verifiedStats: {
    totalPaidTickets: number;
    totalRedeemedTickets: number;
    totalCapacity: number;
  };
  activeSchemeDescription: string;
  initialClassFilter?: string;
}

const ID_NUMBER = new Intl.NumberFormat("id-ID");

function formatIdNumber(val: number): string {
  return ID_NUMBER.format(val);
}

function CountdownClock({
  targetIso,
  label,
  expiredText,
}: {
  targetIso: string;
  label?: string;
  expiredText?: string;
}) {
  const [remaining, setRemaining] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    expired: boolean;
  } | null>(null);

  useEffect(() => {
    const compute = () => {
      const target = Date.parse(targetIso);
      if (Number.isNaN(target)) {
        setRemaining({ days: 0, hours: 0, minutes: 0, seconds: 0, expired: true });
        return;
      }
      const diff = Math.max(0, target - Date.now());
      const days = Math.floor(diff / 86_400_000);
      const hours = Math.floor((diff % 86_400_000) / 3_600_000);
      const minutes = Math.floor((diff % 3_600_000) / 60_000);
      const seconds = Math.floor((diff % 60_000) / 1000);
      setRemaining({ days, hours, minutes, seconds, expired: diff === 0 });
    };
    compute();
    const id = window.setInterval(compute, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (!remaining) {
    return (
      <p className="mt-4 text-sm font-medium" style={{ color: "var(--pb-muted)" }}>
        Memuat hitung mundur rilis tiket…
      </p>
    );
  }

  if (remaining.expired) {
    return (
      <p className="mt-4 text-sm font-semibold" style={{ color: "var(--pb-accent)" }}>
        {expiredText?.trim() || "Jadwal rilis tiket segera dibuka oleh panitia."}
      </p>
    );
  }

  const units = [
    { label: "Hari", value: remaining.days },
    { label: "Jam", value: remaining.hours },
    { label: "Menit", value: remaining.minutes },
    { label: "Detik", value: remaining.seconds },
  ];

  return (
    <div className="mt-5">
      {label?.trim() ? (
        <p className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--pb-accent)" }}>
          {label.trim()}
        </p>
      ) : null}
      <div
        role="timer"
        aria-live="off"
        aria-label={label?.trim() || "Hitung mundur pembukaan tiket"}
        className="grid max-w-md grid-cols-4 gap-2.5"
      >
        {units.map((u) => (
          <div
            key={u.label}
            className="pb-glass-card rounded-xl px-2 py-2.5 text-center"
          >
            <span
              className="block font-display text-2xl font-bold tabular-nums sm:text-3xl"
              style={{ color: "var(--pb-text)" }}
            >
              {String(u.value).padStart(2, "0")}
            </span>
            <span className="mt-0.5 block text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
              {u.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FaqAccordion({ faqs }: { faqs: Array<{ question: string; answer: string }> }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (faqs.length === 0) {
    return (
      <div
        className="border-t py-6 text-sm"
        style={{
          borderColor: "var(--pb-hairline)",
          color: "var(--pb-muted)",
        }}
      >
        Belum ada daftar pertanyaan yang diterbitkan oleh panitia.
      </div>
    );
  }

  return (
    <div
      className="divide-y border-y"
      style={{ borderColor: "var(--pb-hairline)" }}
    >
      {faqs.map((item, idx) => {
        const isOpen = openIndex === idx;
        const panelId = `faq-panel-${idx}`;
        const buttonId = `faq-trigger-${idx}`;
        return (
          <div key={item.question} className="min-w-0">
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[var(--pb-accent)]"
                style={{ color: isOpen ? "var(--pb-accent)" : "var(--pb-text)" }}
              >
                <span className="min-w-0 break-words font-display text-base font-bold sm:text-lg">
                  {item.question}
                </span>
                <ChevronGlyph
                  rotated={isOpen}
                  className="h-5 w-5 shrink-0 transition-transform duration-200"
                />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen ? (
                <m.div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ type: "spring", stiffness: 280, damping: 26 }}
                  className="pb-5 pr-2 text-sm leading-relaxed sm:text-base"
                  style={{ color: "var(--pb-muted)" }}
                >
                  {item.answer}
                </m.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

export function LandingStageClient({
  eventPhase,
  eventMeta,
  themeTokens,
  paymentConfig,
  sections,
  shows,
  barometer,
  verifiedStats,
  activeSchemeDescription,
  initialClassFilter = "ALL",
}: LandingStageClientProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const filterTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { scrollTo } = useSmoothScroll();

  const normalizedInitialFilter = initialClassFilter.trim() || "ALL";
  const [previewShow, setPreviewShow] = useState<PreviewShowItem | null>(null);
  const [activeClassSlug, setActiveClassSlug] = useState<string>(normalizedInitialFilter);

  useStageHeroGsap(heroRef);
  useNusantaraScrollScene(stageRef, [activeClassSlug, shows.length, eventPhase]);

  const maxBarometer = Math.max(1, ...barometer.map((b) => b.paidTickets));
  const totalBarometerPaid = barometer.reduce((sum, b) => sum + b.paidTickets, 0);
  const heroSources = resolveHeroBannerPair(eventMeta.hero_image_url);

  const filterTabs = useMemo(
    () => [
      { key: "ALL", label: "Semua 5 Kelas", accent: "var(--pb-cta-bg)", soft: "var(--pb-surface)" },
      ...shows.map((s) => {
        const tone = CLASS_FRAME_ACCENTS[s.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga;
        return {
          key: s.slug,
          label: s.className,
          accent: tone.accent,
          soft: tone.soft,
        };
      }),
    ],
    [shows]
  );

  const activeTabObj = useMemo(
    () => filterTabs.find((t) => t.key === activeClassSlug) ?? null,
    [filterTabs, activeClassSlug]
  );

  const visibleShows = useMemo(
    () => (activeClassSlug === "ALL" ? shows : shows.filter((s) => s.slug === activeClassSlug)),
    [shows, activeClassSlug]
  );

  function selectClassFilter(nextKey: string) {
    setActiveClassSlug(nextKey);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (nextKey === "ALL") {
      url.searchParams.delete("kelas");
    } else {
      url.searchParams.set("kelas", nextKey);
    }
    const qs = url.searchParams.toString();
    window.history.replaceState(null, "", `${url.pathname}${qs ? `?${qs}` : ""}${url.hash}`);
  }

  function handleFilterKeyDown(e: React.KeyboardEvent, idx: number) {
    if (filterTabs.length === 0) return;
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % filterTabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + filterTabs.length) % filterTabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = filterTabs.length - 1;
    else return;
    e.preventDefault();
    selectClassFilter(filterTabs[nextIdx].key);
    filterTabRefs.current[nextIdx]?.focus();
  }

  const waDigits = eventMeta.contact_wa.replace(/\D/g, "");
  const waHref = waDigits ? `https://wa.me/${waDigits}` : null;

  const heroSection = sections.find((s) => s.sectionKey === "hero") ?? null;
  const bodySections = sections.filter((s) => s.sectionKey !== "hero");

  return (
    <div ref={stageRef}>
      {/* ==============================================================
          1. FULL-BLEED HERO PANGGUNG NUSANTARA (FULL LAYAR TANPA SIDE RAIL)
          - Full width edge-to-edge on load; Batik side rails & rotating ornaments emerge below on scroll
          - Casts a refined layered depth shadow onto the EditorialPageFrame below
          ============================================================== */}
      {heroSection ? (
        <section
          ref={heroRef}
          key="hero"
          aria-labelledby="hero-heading"
          className="pb-hero-stage-shadow relative w-full overflow-hidden border-b"
          style={{
            borderColor: "var(--pb-hairline)",
            backgroundColor: "var(--pb-bg)",
          }}
        >
          <div className="relative min-h-[76dvh] sm:min-h-[82dvh] lg:min-h-[86dvh]">
            <div
              data-gsap="hero-parallax"
              className="absolute inset-0 -top-6 -bottom-6"
            >
              <ThemeAwareImage
                lightSrc={heroSources.lightSrc}
                darkSrc={heroSources.darkSrc}
                alt={`Ilustrasi panggung teater Nusantara ${eventMeta.event_name}`}
                width={1600}
                height={900}
                fetchPriority="high"
                className="h-full w-full"
                imgClassName="h-full w-full object-cover object-center"
              />
            </div>

            {/* Adaptive Light/Dark Atmospheric Scrim */}
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ background: "var(--pb-hero-scrim)" }}
            />

            {/* Editorial Semi-Liquid Glass Hero Card */}
            <div className="relative z-20 mx-auto flex min-h-[76dvh] max-w-[1380px] items-center px-4 py-14 sm:min-h-[82dvh] sm:px-8 lg:min-h-[86dvh] lg:justify-end lg:px-16">
              <div
                data-gsap="hero-glass"
                className="pb-glass-panel relative w-full min-w-0 max-w-xl rounded-2xl p-6 sm:p-8 lg:p-9"
              >
                <FourCornerFiligrees
                  color="var(--pb-accent)"
                  sizeClass="h-5 w-5 sm:h-6 sm:w-6"
                />

                {eventPhase === "SHOWDAY" ? (
                  <div
                    data-gsap="hero-item"
                    role="status"
                    className="pb-glass-pill mb-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold"
                    style={{ color: "var(--pb-accent)" }}
                  >
                    <CheckSealGlyph className="h-4 w-4 shrink-0" />
                    <span>
                      {heroSection.content.showday_badge_text?.trim() ||
                        "Acara Berlangsung Hari Ini: Loket Pengambilan Tiket Dibuka"}
                    </span>
                  </div>
                ) : null}

                <h1
                  id="hero-heading"
                  data-gsap="hero-item"
                  translate="no"
                  className="break-words font-display text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.5rem]"
                  style={{ color: "var(--pb-text)" }}
                >
                  {heroSection.content.heading || eventMeta.event_name}
                </h1>

                <p
                  data-gsap="hero-item"
                  className="mt-4 text-base leading-relaxed sm:text-lg"
                  style={{ color: "var(--pb-text)" }}
                >
                  {heroSection.content.subheading ||
                    "Lima kelas 11 mempersembahkan lima pementasan teater dengan judul, genre, dan kisah yang berbeda dalam satu panggung festival."}
                </p>

                {/* Factual Event Metadata Ledger ([REAL DATA - Diatur di Admin]) */}
                <dl
                  data-gsap="hero-item"
                  className="pb-glass-card mt-5 grid gap-3 rounded-xl p-4 text-xs sm:grid-cols-2 sm:text-sm"
                >
                  <div className="min-w-0">
                    <dt className="font-bold" style={{ color: "var(--pb-accent)" }}>
                      Tanggal &amp; Open Gate
                    </dt>
                    <dd className="mt-0.5 break-words font-medium" style={{ color: "var(--pb-text)" }}>
                      {eventMeta.event_date_label}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="font-bold" style={{ color: "var(--pb-accent)" }}>
                      Lokasi Pertunjukan
                    </dt>
                    <dd className="mt-0.5 break-words font-medium" style={{ color: "var(--pb-text)" }}>
                      {eventMeta.venue_name}
                    </dd>
                  </div>
                </dl>

                {eventPhase === "TEASER" ? (
                  <div data-gsap="hero-item">
                    <CountdownClock
                      targetIso={eventMeta.ticket_release_iso}
                      label={heroSection.content.countdown_label || "Hitung Mundur Pembukaan Tiket"}
                      expiredText={heroSection.content.countdown_expired_text}
                    />
                  </div>
                ) : null}

                {eventPhase === "ARCHIVE" ? (
                  <dl
                    data-gsap="hero-item"
                    className="pb-glass-card mt-5 grid grid-cols-3 gap-2.5 rounded-xl p-3.5 text-center"
                  >
                    <div className="min-w-0">
                      <dd className="font-display text-2xl font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                        {formatIdNumber(verifiedStats.totalPaidTickets)}
                      </dd>
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Tiket Lunas</dt>
                    </div>
                    <div className="min-w-0">
                      <dd className="font-display text-2xl font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                        {formatIdNumber(verifiedStats.totalRedeemedTickets)}
                      </dd>
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Gelang Ditukar</dt>
                    </div>
                    <div className="min-w-0">
                      <dd className="font-display text-2xl font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                        {formatIdNumber(shows.length)}
                      </dd>
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Pementasan</dt>
                    </div>
                  </dl>
                ) : null}

                {/* Phase-Aware CTA Group */}
                <div data-gsap="hero-item" className="mt-6 flex flex-wrap items-center gap-3">
                  {eventPhase === "TEASER" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => scrollTo("pengingat")}
                        className="pb-btn-primary text-sm"
                      >
                        {heroSection.content.teaser_cta_label?.trim() || "Ingatkan Saya Saat Tiket Dibuka"}
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollTo("etalase-pementasan")}
                        className="pb-btn-secondary text-sm"
                      >
                        {heroSection.content.teaser_secondary_cta_label?.trim() || "Lihat 5 Pementasan"}
                      </button>
                    </>
                  ) : eventPhase === "SHOWDAY" ? (
                    <>
                      <Link
                        href="/lacak"
                        className="pb-btn-primary text-sm no-underline"
                      >
                        <TicketGlyph className="h-4 w-4" />
                        <span>Cek Kode Booking</span>
                      </Link>
                      <Link
                        href="/pesan"
                        className="pb-btn-secondary text-sm no-underline"
                      >
                        {heroSection.content.primary_cta_label || "Pesan Tiket Pena Basanta"}
                      </Link>
                    </>
                  ) : eventPhase === "ARCHIVE" ? (
                    <button
                      type="button"
                      onClick={() => scrollTo("arsip")}
                      className="pb-btn-primary text-sm"
                    >
                      {heroSection.content.archive_cta_label?.trim() || "Lihat Dokumentasi & Arsip Festival"}
                    </button>
                  ) : (
                    <>
                      <Link
                        href={heroSection.content.primary_cta_href || "/pesan"}
                        className="pb-btn-primary text-sm no-underline"
                      >
                        <TicketGlyph className="h-4 w-4" />
                        <span>{heroSection.content.primary_cta_label || "Pesan Tiket Pena Basanta"}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => scrollTo("etalase-pementasan")}
                        className="pb-btn-secondary text-sm"
                      >
                        {heroSection.content.secondary_cta_label || "Lihat 5 Pementasan"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Plain solid hairline trim along full-bleed hero base */}
          <div data-gsap="hero-ribbon">
            <ColorfulBatikRibbon />
          </div>
        </section>
      ) : null}

      {/* ==============================================================
          BELOW HERO: EditorialPageFrame with Light/Dark Batik Side Rails
          & Rotating Seam Ornaments emerging smoothly on scroll!
          ============================================================== */}
      <EditorialPageFrame
        pattern={themeTokens.motif}
        intensity={themeTokens.motif_intensity}
      >
        <div>
          {bodySections.map((section, sectionIndex) => {
            const c = section.content;
            const isFirstBody = sectionIndex === 0;

        /* ==============================================================
           2. ETALASE 5 POSTER PEMENTASAN (Jalur 1)
           - Symmetrical Batik header divider (no redundant motif strip underneath)
           - Accessible WAI-ARIA Tablist synced to ?kelas= URL parameter
           - Asymmetric 2 + 3 editorial layout; INNER 2:3 POSTERS 100% CLEAN
           ============================================================== */
        if (section.sectionKey === "posters") {
          const activeLabel = activeTabObj?.label ?? activeClassSlug;
          const activePanelLabelId = activeTabObj
            ? `tab-kelas-${activeTabObj.key}`
            : "tab-kelas-ALL";
          const isUnmatchedFilter = activeClassSlug !== "ALL" && visibleShows.length === 0;

          return (
            <section
              key="posters"
              id="etalase-pementasan"
              aria-labelledby="posters-heading"
              className="relative overflow-x-clip px-4 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24"
            >
              {/* Horizontal Left-Right pair below Hero (tucked neatly below top edge when first section) */}
              <SectionSeamOrnaments
                left="mandala"
                right="kawung"
                withDividerShadow={!isFirstBody}
                offsetBelowTop={isFirstBody}
              />
              <div className="relative z-10">
              <div id="pementasan" className="sr-only" aria-hidden="true" />

              <EditorialSectionHeader
                id="posters-heading"
                title={c.heading || "Etalase 5 Pementasan Kelas 11"}
                subtitle={
                  c.subheading ||
                  "Lima kelas menyajikan lima naskah dengan genre dan cerita berbeda. Klik poster untuk halaman detail penuh, atau tekan Intip Cepat untuk pratinjau sinopsis dan trailer."
                }
                action={
                  eventPhase === "SALES" || eventPhase === "SHOWDAY" ? (
                    <Link
                      href="/pesan"
                      className="inline-flex min-h-[44px] items-center text-sm font-semibold underline underline-offset-4 transition-colors hover:text-[var(--pb-text)]"
                      style={{ color: "var(--pb-accent)" }}
                    >
                      {c.primary_cta_label?.trim() || "Langsung ke halaman pesan tiket"}
                    </Link>
                  ) : null
                }
              />

              {/* Polite live announcement when filter tab changes */}
              <p className="sr-only" aria-live="polite">
                {`Menampilkan ${formatIdNumber(visibleShows.length)} pementasan untuk filter ${activeLabel}.`}
              </p>

              {/* Accessible WAI-ARIA Tablist synced with ?kelas= query param */}
              {shows.length > 1 ? (
                <div
                  role="tablist"
                  aria-label="Filter bingkai kelas pementasan"
                  className="mb-9 flex flex-wrap items-center justify-center gap-2"
                >
                  {filterTabs.map((tab, idx) => {
                    const selected = activeClassSlug === tab.key;
                    const isFirstFallback = isUnmatchedFilter && idx === 0;
                    return (
                      <button
                        key={tab.key}
                        id={`tab-kelas-${tab.key}`}
                        ref={(el) => {
                          filterTabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls="posters-tabpanel"
                        tabIndex={selected || isFirstFallback ? 0 : -1}
                        onKeyDown={(e) => handleFilterKeyDown(e, idx)}
                        onClick={() => selectClassFilter(tab.key)}
                        className="pb-glass-pill relative inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-bold sm:text-sm"
                        style={{
                          borderColor: selected ? tab.accent : undefined,
                          background: selected ? tab.soft : undefined,
                          color: selected ? tab.accent : "var(--pb-text)",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rotate-45"
                          style={{ backgroundColor: tab.accent }}
                        />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {shows.length === 0 ? (
                <div
                  id="posters-tabpanel"
                  role="tabpanel"
                  aria-labelledby={activePanelLabelId}
                  className="rounded border p-10 text-center"
                  style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-hairline)" }}
                >
                  <p className="font-display text-xl font-bold">Daftar 5 pementasan sedang disiapkan</p>
                  <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                    Panitia dapat mengunggah poster, judul, sinopsis, dan trailer melalui Editor 5 Pementasan di Panel Admin.
                  </p>
                </div>
              ) : isUnmatchedFilter ? (
                <div
                  id="posters-tabpanel"
                  role="tabpanel"
                  aria-labelledby="tab-kelas-ALL"
                  className="mx-auto max-w-2xl rounded border p-10 text-center"
                  style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-hairline)" }}
                >
                  <p className="font-display text-xl font-bold">
                    Filter kelas tidak ditemukan
                  </p>
                  <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                    Tidak ada pementasan dengan kode kelas &ldquo;{activeClassSlug}&rdquo;. Pilih salah satu tab kelas di atas atau tampilkan kembali seluruh 5 kelas.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectClassFilter("ALL")}
                    className="pb-btn-primary mt-5 text-sm"
                  >
                    Tampilkan Semua 5 Kelas
                  </button>
                </div>
              ) : (
                <div
                  id="posters-tabpanel"
                  role="tabpanel"
                  aria-labelledby={activePanelLabelId}
                  className="grid gap-6 md:grid-cols-6 lg:grid-cols-12"
                >
                  {visibleShows.map((show, idx) => {
                    const frameAccent =
                      CLASS_FRAME_ACCENTS[show.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga;
                    const locked = eventPhase === "TEASER" && show.publishState === "TEASER_LOCKED";
                    const isSingleFiltered = visibleShows.length === 1;
                    const isTopFeaturedPair = isSingleFiltered || idx < 2;
                    const statusBadge = locked
                      ? "Teaser Terkunci"
                      : eventPhase === "TEASER"
                        ? "Teaser"
                        : show.scheduleLabel;

                    return (
                      <article
                        key={show.id}
                        data-gsap-reveal
                        className={`pb-poster-card pb-glass-card relative flex min-w-0 flex-col overflow-hidden rounded-2xl ${
                          isSingleFiltered
                            ? "md:col-span-6 lg:col-span-8 lg:col-start-3"
                            : isTopFeaturedPair
                              ? "md:col-span-3 lg:col-span-6"
                              : "md:col-span-2 lg:col-span-4"
                        }`}
                        style={{
                          borderColor: frameAccent.accent,
                        }}
                      >
                        {/* Delicate top accent hairline */}
                        <div
                          aria-hidden="true"
                          className="h-1 w-full"
                          style={{ backgroundColor: frameAccent.accent }}
                        />

                        <CornerFiligree
                          position="br"
                          color={frameAccent.accent}
                          className="h-6 w-6 opacity-50"
                        />

                        <div
                          className={
                            isTopFeaturedPair
                              ? "flex flex-1 flex-col sm:flex-row"
                              : "flex flex-1 flex-col"
                          }
                        >
                          {/* Class Poster Placed Inside the User's Uploaded Antique Baroque Frame */}
                          <div
                            className={
                              isTopFeaturedPair
                                ? "flex items-center justify-center p-4 sm:w-[48%] sm:shrink-0 sm:p-5"
                                : "flex items-center justify-center p-4 pb-1"
                            }
                          >
                            {locked ? (
                              <div className="w-full max-w-[270px]">
                                <OrnatePosterFrame
                                  alt={`Poster ${show.className} terkunci`}
                                  regionThemeKey={show.regionThemeKey}
                                  locked
                                  lockedClassName={show.className}
                                />
                              </div>
                            ) : (
                              <Link
                                href={`/pementasan/${show.slug}`}
                                className="block w-full max-w-[270px] no-underline"
                              >
                                <OrnatePosterFrame
                                  posterUrl={show.posterUrl}
                                  alt={`Poster pementasan ${show.title} dari ${show.className}`}
                                  regionThemeKey={show.regionThemeKey}
                                  overlayLabel={{ className: show.className, title: show.title }}
                                />
                              </Link>
                            )}
                          </div>

                          {/* Editorial Card Copy & Dual Actions */}
                          <div className="relative z-10 flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className="inline-flex items-center rounded border px-2.5 py-0.5 text-xs font-bold"
                                style={{
                                  backgroundColor: frameAccent.soft,
                                  borderColor: frameAccent.accent,
                                  color: frameAccent.accent,
                                }}
                              >
                                {show.className}
                              </span>
                              <span
                                className="text-xs font-semibold"
                                style={{ color: "var(--pb-muted)" }}
                              >
                                {statusBadge}
                              </span>
                            </div>

                            <h3 className="mt-3 break-words font-display text-xl font-bold leading-snug sm:text-2xl">
                              {locked ? (
                                <span style={{ color: "var(--pb-text)" }}>
                                  Pementasan {show.className}
                                </span>
                              ) : (
                                <Link
                                  href={`/pementasan/${show.slug}`}
                                  className="no-underline underline-offset-4 hover:underline"
                                  style={{ color: "var(--pb-text)" }}
                                >
                                  {show.title}
                                </Link>
                              )}
                            </h3>

                            <p
                              className="mt-2 line-clamp-3 flex-1 break-words text-sm leading-relaxed"
                              style={{ color: "var(--pb-muted)" }}
                            >
                              {locked
                                ? "Judul, poster, dan trailer kelas ini sedang menunggu jadwal pembukaan resmi panitia."
                                : normalizeNeutralTagline(show.tagline)}
                            </p>

                            {!locked ? (
                              <div
                                className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-3.5"
                                style={{ borderColor: "var(--pb-border-subtle)" }}
                              >
                                <Link
                                  href={`/pementasan/${show.slug}`}
                                  className="inline-flex min-h-[44px] items-center text-sm font-bold underline underline-offset-4 transition-colors hover:text-[var(--pb-text)]"
                                  style={{ color: frameAccent.accent }}
                                >
                                  Lihat Detail Penuh
                                </Link>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewShow({
                                      id: show.id,
                                      slug: show.slug,
                                      className: show.className,
                                      title: show.title,
                                      tagline: show.tagline,
                                      synopsisShort: show.synopsisShort,
                                      posterUrl: show.posterUrl,
                                      trailerUrl: show.trailerUrl,
                                      scheduleLabel: show.scheduleLabel,
                                      durationLabel: show.durationLabel,
                                      regionThemeKey: show.regionThemeKey,
                                    })
                                  }
                                  className="pb-glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                                  style={{
                                    borderColor: frameAccent.accent,
                                    color: frameAccent.accent,
                                  }}
                                >
                                  <PlayGlyph className="h-3.5 w-3.5" />
                                  <span>Intip Cepat</span>
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              </div>
            </section>
          );
        }

        /* ==============================================================
           3. RINGKASAN ACARA & PENGENALAN FESTIVAL (about)
           - Band A: Theme-Aware Light/Dark Storytelling Strip + Semi-Liquid Glass Card
           - Band B: Open Twin-Medallion Editorial Spread with Sculpted Light/Dark Medallions
           ============================================================== */
        if (section.sectionKey === "about") {
          // In ARCHIVE phase, pre-event ticketing/purchase intro is hidden so only documentation remains
          if (eventPhase === "ARCHIVE") return null;

          const customBanner = c.banner_image_url?.trim() || "";
          const isTeaser = eventPhase === "TEASER";
          const schemeText = isTeaser
            ? c.teaser_note?.trim() ||
              "Penjualan tiket belum dibuka. Intip 5 pementasan kelas 11 terlebih dahulu dan daftar pengingat agar langsung mendapat kabar saat tiket dirilis."
            : c.scheme_note?.trim() || activeSchemeDescription;
          const aboutPrimaryLabel = isTeaser
            ? c.teaser_cta_label?.trim() || "Ingatkan Saya Saat Tiket Dibuka"
            : c.primary_cta_label?.trim() || "Pesan Tiket Pena Basanta";
          const aboutPrimaryHref = isTeaser
            ? "/#pengingat"
            : c.primary_cta_href?.trim() || "/pesan";
          const aboutSecondaryLabel = isTeaser
            ? c.teaser_secondary_cta_label?.trim() || "Lihat 5 Pementasan"
            : c.secondary_cta_label?.trim() || "";
          const aboutSecondaryHref = isTeaser
            ? "/#etalase-pementasan"
            : c.secondary_cta_href?.trim() || "/#etalase-pementasan";
          const aboutLowerHeading =
            c.secondary_heading?.trim() || "Ruang apresiasi karya teater siswa kelas 11";

          const renderAboutAction = (
            href: string,
            label: string,
            variantClass: string
          ) => {
            if (href.startsWith("/#")) {
              const targetId = href.slice(2);
              return (
                <button
                  type="button"
                  onClick={() => scrollTo(targetId)}
                  className={`${variantClass} text-sm`}
                >
                  <span>{label}</span>
                </button>
              );
            }
            return (
              <Link href={href} className={`${variantClass} text-sm no-underline`}>
                <span>{label}</span>
              </Link>
            );
          };

          return (
            <section key="about" aria-labelledby="about-heading" className="relative overflow-x-clip">
              {/* Band A: Theme-Aware Storytelling Strip */}
              {!isFirstBody ? <div className="pb-section-divider-shadow" aria-hidden="true" /> : null}
              <div
                className="pb-hero-stage-shadow relative overflow-hidden border-b"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: "var(--pb-hairline)",
                }}
              >
                <div data-gsap="story-parallax" className="absolute inset-0 -top-8 -bottom-8">
                  <ThemeAwareImage
                    lightSrc={customBanner || "/artwork/story-band-light.webp"}
                    darkSrc={customBanner || "/artwork/story-band-dark.webp"}
                    alt=""
                    ariaHidden
                    width={1400}
                    height={788}
                    loading="lazy"
                    className="h-full w-full"
                    imgClassName="h-full w-full object-cover object-center"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{ background: "var(--pb-story-scrim)" }}
                />

                <div className="relative z-20 mx-auto max-w-6xl px-4 py-14 sm:px-8 lg:px-14 lg:py-16">
                  <div
                    data-gsap-reveal
                    className="pb-glass-panel relative max-w-xl rounded-2xl p-6 sm:p-8"
                  >
                    <FourCornerFiligrees color="var(--pb-accent)" sizeClass="h-5 w-5" />
                    <h2
                      id="about-heading"
                      className="font-display text-3xl font-bold leading-tight sm:text-4xl"
                      style={{ color: "var(--pb-text)" }}
                    >
                      {c.heading || "Lima kelas, lima naskah, satu festival teater"}
                    </h2>
                    {c.subheading ? (
                      <p className="mt-3 text-base leading-relaxed" style={{ color: "var(--pb-text)" }}>
                        {c.subheading}
                      </p>
                    ) : null}
                    {schemeText ? (
                      <p
                        className="pb-glass-card mt-4 rounded-xl px-4 py-3 text-sm font-medium leading-relaxed"
                        style={{ color: "var(--pb-accent)" }}
                      >
                        {schemeText}
                      </p>
                    ) : null}
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      {renderAboutAction(aboutPrimaryHref, aboutPrimaryLabel, "pb-btn-primary")}
                      {aboutSecondaryLabel
                        ? renderAboutAction(
                            aboutSecondaryHref,
                            aboutSecondaryLabel,
                            "pb-btn-secondary"
                          )
                        : null}
                    </div>
                  </div>
                </div>

                <ColorfulBatikRibbon />
              </div>

              {/* Band B: Open Symmetrical Dual-Medallion Spread on Lontar Paper (no nested boxes) */}
              <div className="relative overflow-x-clip px-4 py-14 sm:px-8 lg:px-12 lg:py-20">
                {/* Single ceremonial Gunungan Wayang on Band A -> Band B seam */}
                <SectionSeamOrnaments right="gunungan" />
                <div
                  data-gsap-reveal
                  className="relative z-10 mx-auto flex max-w-5xl flex-col items-center gap-10 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="hidden pt-2 lg:block">
                    <HeritageCircularMedallion variant="kawung" />
                  </div>

                  <div className="min-w-0 max-w-2xl text-center">
                    <h3
                      className="font-display text-2xl font-bold sm:text-3xl"
                      style={{ color: "var(--pb-text)" }}
                    >
                      {aboutLowerHeading}
                    </h3>
                    {c.body ? (
                      <p
                        className="mt-4 text-sm leading-relaxed sm:text-base"
                        style={{ color: "var(--pb-muted)" }}
                      >
                        {c.body}
                      </p>
                    ) : null}

                    {c.highlights && c.highlights.length > 0 ? (
                      <dl className="mt-8 grid gap-x-8 gap-y-6 text-left sm:grid-cols-2">
                        {c.highlights.map((hl) => (
                          <div
                            key={hl.title}
                            className="min-w-0 border-t pt-4"
                            style={{ borderColor: "var(--pb-hairline)" }}
                          >
                            <dt className="font-display text-base font-bold" style={{ color: "var(--pb-text)" }}>
                              {hl.title}
                            </dt>
                            <dd className="mt-1.5 text-xs leading-relaxed sm:text-sm" style={{ color: "var(--pb-muted)" }}>
                              {hl.description}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </div>

                  <div className="hidden pt-2 lg:block">
                    <HeritageCircularMedallion variant="gunungan" />
                  </div>
                </div>
              </div>
            </section>
          );
        }

        /* ==============================================================
           4. BAROMETER ANTUSIASME 5 KELAS (PAID / REDEEMED ONLY)
           - Asymmetric header row (left title + right verified total) for varied section rhythm
           ============================================================== */
        if (section.sectionKey === "barometer") {
          if (!paymentConfig.show_barometer || eventPhase === "TEASER") {
            return null;
          }
          return (
            <section
              key="barometer"
              aria-labelledby="barometer-heading"
              className="relative overflow-x-clip px-4 py-12 sm:px-8 lg:px-12 lg:py-16"
            >
              {/* Single Javanese Kayon ornament on left seam */}
              <SectionSeamOrnaments left="kayon" />
              <div className="relative z-10 mx-auto max-w-5xl">
                <div className="mb-8 flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: "var(--pb-hairline)" }}>
                  <div className="min-w-0">
                    <h2
                      id="barometer-heading"
                      className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
                      style={{ color: "var(--pb-text)" }}
                    >
                      {c.heading || "Barometer Antusiasme 5 Kelas"}
                    </h2>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                      {c.subheading ||
                        "Menghitung tiket berstatus lunas (PAID) atau sudah tukar gelang (REDEEMED) saja agar data dukungan tetap jujur."}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                    Total: {formatIdNumber(totalBarometerPaid)} tiket terverifikasi
                  </p>
                </div>

                <div
                  data-gsap-reveal
                  className="pb-glass-panel space-y-5 rounded-2xl p-6 sm:p-8"
                >
                  {barometer.map((row) => {
                    const frameAccent =
                      CLASS_FRAME_ACCENTS[row.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga;
                    const pct =
                      totalBarometerPaid === 0
                        ? 0
                        : Math.max(4, Math.round((row.paidTickets / maxBarometer) * 100));
                    return (
                      <div key={row.showId} className="space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <Link
                            href={`/pementasan/${row.slug}`}
                            className="inline-flex min-w-0 items-center gap-2 font-bold no-underline underline-offset-4 hover:underline"
                            style={{ color: "var(--pb-text)" }}
                          >
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rotate-45"
                              style={{ backgroundColor: frameAccent.accent }}
                            />
                            <span className="break-words">
                              {row.className} · {row.title}
                            </span>
                          </Link>
                          <span
                            className="shrink-0 font-semibold tabular-nums"
                            style={{ color: frameAccent.accent }}
                          >
                            {formatIdNumber(row.paidTickets)} tiket terverifikasi
                          </span>
                        </div>
                        <div
                          className="h-3.5 w-full overflow-hidden rounded-full border"
                          style={{
                            backgroundColor: "var(--pb-bg)",
                            borderColor: "var(--pb-border-subtle)",
                          }}
                        >
                          <div
                            data-gsap-bar
                            className="h-full origin-left rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: frameAccent.accent,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {totalBarometerPaid === 0 ? (
                    <p
                      className="border-t pt-4 text-sm"
                      style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}
                    >
                      {c.body?.trim() ||
                        "Belum ada tiket lunas yang memilih dukungan kelas. Pilih kelas dukungan Anda di halaman Pesan Tiket."}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>
          );
        }

        /* ==============================================================
           5. INFORMASI HARI-H, LOKASI, & ATURAN RUANG TEATER
           - Asymmetric 12-col editorial split (replaces generic 4-card bento mosaic)
           ============================================================== */
        if (section.sectionKey === "info") {
          // Hide Hari-H ticketing / loket rules during ARCHIVE documentation phase
          if (eventPhase === "ARCHIVE") return null;

          const customLoketTitle = c.loket_title?.trim() || "Pengambilan Tiket di Loket";
          const customLoketNote =
            c.loket_a_note && !/Meja Loket [AB]/i.test(c.loket_a_note)
              ? c.loket_a_note
              : "Tunjukkan Kode Booking dan Nama Pemesan di loket pada Hari-H untuk pengambilan tiket dan penukaran gelang masuk. Pelunasan reservasi Bayar di Sekolah serta bantuan kendala pesanan juga dilayani langsung di loket panitia sebelum open gate.";
          const customRundownTitle = c.rundown_title?.trim() || "Susunan Waktu Hari-H";
          const customRulesTitle = c.rules_title?.trim() || "Aturan Ruang Teater";

          return (
            <section
              key="info"
              id="info"
              aria-labelledby="info-heading"
              className="relative overflow-x-clip px-4 py-16 sm:px-8 lg:px-12 lg:py-20"
            >
              {/* Symmetrical Left-Right horizontal seam: Batik Soga Floral + Wayang Kulit */}
              <SectionSeamOrnaments left="bunga_soga" right="wayang" />
              <div className="relative z-10 mx-auto grid max-w-6xl gap-10 lg:grid-cols-12 lg:gap-12">
                {/* Left Column: Heading, Venue, Maps, & Pengambilan Tiket di Loket */}
                <div data-gsap-reveal className="min-w-0 space-y-6 lg:col-span-5">
                  <div>
                    <h2
                      id="info-heading"
                      className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
                      style={{ color: "var(--pb-text)" }}
                    >
                      {c.heading || "Informasi Hari-H, Lokasi, dan Aturan Ruang Teater"}
                    </h2>
                    {c.subheading ? (
                      <p className="mt-2.5 text-sm leading-relaxed sm:text-base" style={{ color: "var(--pb-muted)" }}>
                        {c.subheading}
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t pt-5" style={{ borderColor: "var(--pb-hairline)" }}>
                    <div className="flex items-start gap-3">
                      <MapPinGlyph className="mt-1 h-5 w-5 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-bold" style={{ color: "var(--pb-text)" }}>
                          {eventMeta.venue_name}
                        </h3>
                        <p className="mt-1 break-words text-sm leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                          {eventMeta.venue_address}
                        </p>
                        <p className="mt-2 text-sm font-semibold" style={{ color: "var(--pb-accent)" }}>
                          Open Gate: {eventMeta.open_gate_label}
                        </p>
                        {eventMeta.maps_url ? (
                          <a
                            href={eventMeta.maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pb-btn-secondary mt-4 text-xs no-underline"
                          >
                            Buka Petunjuk Arah di Google Maps
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div
                      className="pb-glass-card rounded-2xl p-5"
                      style={{
                        borderColor: "var(--pb-accent)",
                      }}
                    >
                      <h3 className="font-display text-lg font-bold" style={{ color: "var(--pb-accent)" }}>
                        {customLoketTitle}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--pb-text)" }}>
                        {customLoketNote}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right Column: Unified Editorial Ledger (Rundown + Numbered Rules) */}
                <div data-gsap-reveal className="min-w-0 space-y-8 lg:col-span-7">
                  {c.rundown && c.rundown.length > 0 ? (
                    <div className="pb-glass-panel rounded-2xl p-6 sm:p-7">
                      <h3 className="font-display text-xl font-bold" style={{ color: "var(--pb-text)" }}>
                        {customRundownTitle}
                      </h3>
                      <dl className="mt-4 divide-y text-sm" style={{ borderColor: "var(--pb-border-subtle)" }}>
                        {c.rundown.map((item) => (
                          <div key={item.time + item.activity} className="grid gap-1 py-3 sm:grid-cols-12">
                            <dt className="font-semibold tabular-nums sm:col-span-4" style={{ color: "var(--pb-accent)" }}>
                              {item.time}
                            </dt>
                            <dd className="min-w-0 break-words sm:col-span-8" style={{ color: "var(--pb-text)" }}>
                              {item.activity}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : null}

                  {c.rules && c.rules.length > 0 ? (
                    <div>
                      <h3 className="font-display text-xl font-bold" style={{ color: "var(--pb-text)" }}>
                        {customRulesTitle}
                      </h3>
                      <ol
                        className="mt-4 divide-y border-y"
                        style={{ borderColor: "var(--pb-hairline)" }}
                      >
                        {c.rules.map((rule, idx) => (
                          <li key={rule.title} className="flex items-start gap-4 py-4">
                            <span
                              aria-hidden="true"
                              className="mt-0.5 shrink-0 font-display text-lg font-bold tabular-nums"
                              style={{ color: "var(--pb-accent)" }}
                            >
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <div className="min-w-0">
                              <h4 className="font-display text-base font-bold sm:text-lg" style={{ color: "var(--pb-text)" }}>
                                {rule.title}
                              </h4>
                              <p className="mt-1 break-words text-sm leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                                {rule.detail}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          );
        }

        /* ==============================================================
           6. FAQ KHUSUS PENA BASANTA
           - Asymmetric 4 + 8 editorial layout with bottom-hairline accordion
           ============================================================== */
        if (section.sectionKey === "faq") {
          // Hide ticket-buying FAQ during ARCHIVE documentation phase
          if (eventPhase === "ARCHIVE") return null;
          return (
            <section
              key="faq"
              id="faq"
              aria-labelledby="faq-heading"
              className="relative overflow-x-clip px-4 py-14 sm:px-8 lg:px-12 lg:py-20"
            >
              {/* Single Batik Kawung ornament on top-right FAQ seam */}
              <SectionSeamOrnaments right="kawung" />
              <div className="relative z-10 mx-auto grid max-w-6xl gap-8 lg:grid-cols-12 lg:gap-12">
                <div className="min-w-0 lg:col-span-4">
                  <div className="lg:sticky lg:top-24">
                    <h2
                      id="faq-heading"
                      className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
                      style={{ color: "var(--pb-text)" }}
                    >
                      {c.heading || "Pertanyaan yang Sering Diajukan"}
                    </h2>
                    {c.subheading ? (
                      <p className="mt-2.5 text-sm leading-relaxed sm:text-base" style={{ color: "var(--pb-muted)" }}>
                        {c.subheading}
                      </p>
                    ) : null}
                    {waHref || eventMeta.contact_email ? (
                      <div className="mt-5 flex flex-wrap gap-3 text-sm">
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4 transition-colors hover:text-[var(--pb-text)]"
                            style={{ color: "var(--pb-accent)" }}
                          >
                            Tanya panitia di WhatsApp
                          </a>
                        ) : null}
                        {eventMeta.contact_email ? (
                          <a
                            href={`mailto:${eventMeta.contact_email}`}
                            className="inline-flex min-h-[44px] items-center break-all font-semibold underline underline-offset-4 transition-colors hover:text-[var(--pb-text)]"
                            style={{ color: "var(--pb-accent)" }}
                          >
                            {eventMeta.contact_email}
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="min-w-0 lg:col-span-8">
                  <FaqAccordion faqs={c.faqs ?? []} />
                </div>
              </div>
            </section>
          );
        }

        /* ==============================================================
           7. TEASER REMINDER FORM (FASE 1)
           ============================================================== */
        if (section.sectionKey === "teaser_reminder") {
          if (eventPhase !== "TEASER") return null;
          return (
            <section
              key="teaser_reminder"
              id="pengingat"
              aria-labelledby="teaser-heading"
              className="px-4 py-14 sm:px-8 lg:px-12 lg:py-16"
            >
              <div
                data-gsap-reveal
                className="pb-glass-panel relative mx-auto max-w-3xl overflow-hidden rounded-2xl"
              >
                <div className="pb-batik-spectrum-bar" aria-hidden="true" />
                <div className="relative p-7 sm:p-10">
                  <FourCornerFiligrees color="var(--pb-accent)" sizeClass="h-10 w-10" />
                  <div className="relative z-10">
                    <EditorialSectionHeader
                      id="teaser-heading"
                      title={c.heading || "Daftar Pengingat Rilis Tiket"}
                      subtitle={c.subheading}
                    />
                    {c.body?.trim() ? (
                      <p className="mb-5 text-center text-sm leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                        {c.body}
                      </p>
                    ) : null}
                    <TeaserReminderForm />
                  </div>
                </div>
              </div>
            </section>
          );
        }

        /* ==============================================================
           8. ARSIP & DOKUMENTASI DIGITAL (FASE 4)
           - Pure post-event documentation: summary explanation, aftermovie/recording,
             photo gallery, archive highlights, and optional ticket history link.
           ============================================================== */
        if (section.sectionKey === "archive") {
          if (eventPhase !== "ARCHIVE") return null;
          const archivePhotos = c.archive_photos ?? [];
          const archiveHighlights = c.highlights ?? [];
          const archiveCtaLabel = c.primary_cta_label?.trim() || "Cek Riwayat Tiket Anda";
          const archiveCtaHref = c.primary_cta_href?.trim() || "/lacak";

          return (
            <section
              key="archive"
              id="arsip"
              aria-labelledby="archive-heading"
              className="relative overflow-x-clip px-4 py-14 sm:px-8 lg:px-12 lg:py-20"
            >
              <SectionSeamOrnaments
                left="bunga_soga"
                right="gunungan"
                withDividerShadow={!isFirstBody}
                offsetBelowTop={isFirstBody}
              />
              <div
                data-gsap-reveal
                className="pb-glass-panel relative z-10 mx-auto max-w-5xl overflow-hidden rounded-2xl"
              >
                <div className="pb-batik-spectrum-bar" aria-hidden="true" />
                <div className="relative p-7 sm:p-10">
                  <FourCornerFiligrees color="var(--pb-accent)" sizeClass="h-6 w-6" />
                  <div className="relative z-10 space-y-8">
                    <EditorialSectionHeader
                      id="archive-heading"
                      title={c.heading || "Dokumentasi & Arsip Digital Pena Basanta"}
                      subtitle={c.subheading}
                    />

                    {c.archive_summary_note ? (
                      <p
                        className="mx-auto max-w-3xl whitespace-pre-line text-center text-sm leading-relaxed sm:text-base"
                        style={{ color: "var(--pb-text)" }}
                      >
                        {c.archive_summary_note}
                      </p>
                    ) : null}

                    {c.archive_video_url ? (
                      <div className="mx-auto max-w-3xl">
                        <TrailerFacade
                          trailerUrl={c.archive_video_url}
                          showTitle={`Dokumentasi Video ${eventMeta.event_name}`}
                          posterUrl={heroSources.darkSrc}
                        />
                      </div>
                    ) : null}

                    {archivePhotos.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {archivePhotos.map((photo, i) => (
                          <figure
                            key={`${photo.url}-${i}`}
                            className="pb-glass-card overflow-hidden rounded-xl"
                          >
                            <img
                              src={photo.url}
                              alt={photo.caption || `Dokumentasi ${eventMeta.event_name} #${i + 1}`}
                              width={640}
                              height={420}
                              loading="lazy"
                              className="aspect-[3/2] w-full object-cover"
                            />
                            {photo.caption ? (
                              <figcaption
                                className="p-3 text-xs leading-relaxed"
                                style={{ color: "var(--pb-muted)" }}
                              >
                                {photo.caption}
                              </figcaption>
                            ) : null}
                          </figure>
                        ))}
                      </div>
                    ) : null}

                    {archiveHighlights.length > 0 ? (
                      <dl className="grid gap-4 text-left sm:grid-cols-2">
                        {archiveHighlights.map((hl, idx) => (
                          <div
                            key={`${hl.title}-${idx}`}
                            className="pb-glass-card rounded-xl p-4"
                          >
                            <dt
                              className="font-display text-base font-bold"
                              style={{ color: "var(--pb-text)" }}
                            >
                              {hl.title}
                            </dt>
                            <dd
                              className="mt-1.5 text-xs leading-relaxed sm:text-sm"
                              style={{ color: "var(--pb-muted)" }}
                            >
                              {hl.description}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}

                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => scrollTo("etalase-pementasan")}
                        className="pb-btn-primary text-sm"
                      >
                        Jelajahi Dokumentasi 5 Pementasan
                      </button>
                      {archiveCtaLabel ? (
                        <Link
                          href={archiveCtaHref}
                          className="pb-btn-secondary text-sm no-underline"
                        >
                          {archiveCtaLabel}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        return null;
          })}
        </div>
      </EditorialPageFrame>

      {/* Shared Accessible WAI-ARIA Quick Preview Modal ("Intip Cepat") */}
      <QuickPreviewModal
        show={previewShow}
        onClose={() => setPreviewShow(null)}
        showTicketCta={eventPhase === "SALES" || eventPhase === "SHOWDAY"}
      />
    </div>
  );
}

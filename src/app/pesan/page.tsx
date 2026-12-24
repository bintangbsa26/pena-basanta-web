import React from "react";
import Link from "next/link";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import {
  EditorialPageFrame,
  EditorialSectionHeader,
} from "@/components/nusantara/NusantaraOrnaments";
import { BookingFlowClient } from "@/components/checkout/BookingFlowClient";
import { TeaserReminderForm } from "@/components/public/TeaserReminderForm";
import { CountdownDisplay } from "@/components/public/CountdownDisplay";
import { normalizeNeutralTagline } from "@/lib/client/show-display";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pesan Tiket",
  description: "Pesan tiket resmi Pena Basanta tanpa membuat akun dengan 3 pilihan pembayaran.",
};

export default async function PesanPage({
  searchParams,
}: {
  searchParams: Promise<{ drama?: string; kelas?: string }>;
}) {
  const sp = await searchParams;
  const bundle = await getPublicSiteBundle();
  const { settings, shows } = bundle;
  const { eventPhase, eventMeta, themeTokens } = settings;

  const querySlug = (sp.drama || sp.kelas || "").toLowerCase();
  const matchedShow = querySlug
    ? shows.find((s) => s.slug.toLowerCase() === querySlug)
    : null;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={eventMeta} eventPhase={eventPhase} />

      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={themeTokens.motif}
          intensity={themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-8 lg:py-12">
            <div className="mb-8 border-b pb-6" style={{ borderColor: "var(--pb-hairline)" }}>
              <h1 className="font-display text-3xl font-bold sm:text-4xl" style={{ color: "var(--pb-text)" }}>
                {eventPhase === "TEASER"
                  ? "Penjualan Tiket Segera Dibuka"
                  : eventPhase === "ARCHIVE"
                    ? "Penjualan Tiket Telah Berakhir"
                    : `Pesan Tiket ${eventMeta.event_name}`}
              </h1>
              <p className="mt-2 max-w-2xl text-sm sm:text-base" style={{ color: "var(--pb-muted)" }}>
                {eventPhase === "TEASER"
                  ? "Pemesanan tiket masih menunggu jadwal rilis resmi panitia. Daftarkan email Anda di bawah untuk mendapatkan kabar lebih awal."
                  : eventPhase === "ARCHIVE"
                    ? "Seluruh rangkaian pementasan Pena Basanta telah selesai. Anda masih dapat memeriksa riwayat tiket di halaman Cek Tiket atau melihat arsip di Beranda."
                    : "Pemesanan langsung tanpa membuat akun. Kuota tiket dipantau real-time lintas pembayaran otomatis, transfer manual, dan bayar di sekolah."}
              </p>
            </div>

            {eventPhase === "TEASER" ? (
              <div
                className="mx-auto max-w-2xl rounded border p-6 sm:p-8"
                style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-hairline)" }}
              >
                <EditorialSectionHeader title="Pengingat Rilis Tiket" />
                <CountdownDisplay
                  targetIso={eventMeta.ticket_release_iso}
                  label="Perkiraan waktu pembukaan tiket"
                />
                <TeaserReminderForm />
              </div>
            ) : eventPhase === "ARCHIVE" ? (
              <div
                className="max-w-2xl rounded border p-6 sm:p-8"
                style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-hairline)" }}
              >
                <p className="text-base" style={{ color: "var(--pb-text)" }}>
                  Terima kasih atas antusiasme penonton. Kunjungi Beranda untuk melihat dokumentasi arsip 5 pementasan kelas 11.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href="/#arsip" className="pb-btn-primary text-sm no-underline">
                    Lihat Arsip Digital
                  </Link>
                  <Link href="/lacak" className="pb-btn-secondary text-sm no-underline">
                    Cek Riwayat Tiket
                  </Link>
                </div>
              </div>
            ) : (
              <BookingFlowClient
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
                }))}
                initialSelectedShowId={matchedShow?.id ?? null}
              />
            )}
          </div>
        </EditorialPageFrame>
      </main>

      <SiteFooter eventMeta={eventMeta} eventPhase={eventPhase} themeTokens={themeTokens} />
    </div>
  );
}
import React from "react";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { LookupClient } from "@/components/tickets/LookupClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cek & Unduh Tiket",
  description: "Lacak status pesanan, unggah bukti transfer, dan unduh E-Ticket Pena Basanta.",
};

export default async function LacakPage() {
  const { settings } = await getPublicSiteBundle();

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-8 lg:py-14">
            <div className="mb-8 max-w-2xl">
              <h1 className="font-display text-3xl font-bold sm:text-4xl">
                Cek Status &amp; Unduh E-Ticket
              </h1>
              <p className="mt-2 text-sm leading-relaxed sm:text-base" style={{ color: "var(--pb-muted)" }}>
                Masukkan Kode Booking dan 4 digit terakhir nomor WhatsApp (atau alamat email) untuk memeriksa status pembayaran, mengunggah bukti transfer manual, atau mengunduh E-Ticket dan kartu IG Story.
              </p>
            </div>

            <LookupClient />
          </div>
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
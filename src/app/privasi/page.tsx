import React from "react";
import Link from "next/link";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kebijakan Privasi & Retensi Data H+30",
};

export default async function PrivacyPage() {
  const { settings } = await getPublicSiteBundle();

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-8">
            <h1 className="font-display text-3xl font-bold sm:text-4xl">
              Kebijakan Privasi &amp; Retensi Data Penonton
            </h1>
            <p className="mt-3 text-sm" style={{ color: "var(--pb-muted)" }}>
              Berlaku untuk seluruh transaksi tiket di situs resmi {settings.eventMeta.event_name}.
            </p>

            <div className="mt-8 space-y-6 text-base leading-relaxed">
              <section>
                <h2 className="font-display text-xl font-bold">1. Data yang dikumpulkan</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                  Saat memesan tiket tanpa akun (Guest Checkout), kami hanya mengumpulkan Nama Lengkap Pemesan, Nomor WhatsApp, Alamat Email, Kategori Penonton, serta bukti transfer khusus jalur Transfer Bank Manual. Data ini hanya dipakai untuk menerbitkan E-Ticket, memverifikasi pembayaran, dan validasi penukaran gelang di loket Hari-H.
                </p>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold">2. Perlindungan bukti transfer dan akses tiket</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                  Foto bukti transfer tidak pernah diletakkan di direktori publik. File disimpan di penyimpanan privat terisolasi dan hanya dapat dilihat oleh Super Admin melalui tautan bertanda tangan kriptografi berumur 5 menit. Pelacakan mandiri di halaman Cek Tiket memerlukan kecocokan Kode Booking acak beserta 4 digit terakhir nomor WhatsApp atau alamat email Anda.
                </p>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold">3. Penghapusan otomatis pada H+30 pasca-acara</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                  Tiga puluh hari setelah acara memasuki Fase Arsip Digital (H+30), seluruh file bukti transfer dihapus permanen dari server dan kolom Nomor WhatsApp serta Email pada catatan pesanan dianonimkan. Panitia hanya menyimpan angka agregat penjualan dan kehadiran untuk laporan pertanggungjawaban sekolah.
                </p>
              </section>

              <section>
                <h2 className="font-display text-xl font-bold">4. Kontak privasi</h2>
                <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                  Untuk permintaan koreksi atau pertanyaan privasi, hubungi panitia melalui {settings.eventMeta.contact_email}.
                </p>
              </section>
            </div>

            <div className="mt-10">
              <Link href="/" className="pb-btn-secondary text-sm no-underline">
                Kembali ke Beranda
              </Link>
            </div>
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
import React from "react";
import Link from "next/link";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Syarat & Ketentuan Pemesanan Tiket",
};

export default async function TermsPage() {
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
              Syarat &amp; Ketentuan Tiket {settings.eventMeta.event_name}
            </h1>
            <p className="mt-3 text-sm" style={{ color: "var(--pb-muted)" }}>
              Dengan menyelesaikan pemesanan tiket, pembeli menyetujui seluruh ketentuan operasional di bawah ini.
            </p>

            <ol className="mt-8 list-decimal space-y-5 pl-5 text-sm leading-relaxed" style={{ color: "var(--pb-text)" }}>
              <li>
                <strong>Batas jumlah tiket:</strong> Setiap transaksi dapat memesan minimal 1 dan maksimal 5 tiket.
              </li>
              <li>
                <strong>Non-refundable dan nama terkunci:</strong> Seluruh tiket yang telah lunas bersifat tidak dapat dikembalikan (non-refundable). Nama lengkap pemesan terkunci sesuai isian saat checkout dan dicocokkan oleh petugas loket saat penukaran gelang.
              </li>
              <li>
                <strong>Penukaran gelang wajib sekaligus per kode booking:</strong> Untuk menjaga kelancaran antrean loket, seluruh tiket dalam 1 kode booking wajib ditukar gelang dalam satu waktu secara bersamaan (tidak melayani penukaran parsial).
              </li>
              <li>
                <strong>Jalur Bayar di Sekolah:</strong> Setiap nomor WhatsApp dibatasi maksimal 1 pesanan Bayar di Sekolah yang belum lunas dalam satu waktu. Panitia berhak melakukan pembatalan dan pengembalian kuota (Cancel &amp; Restock) apabila pesanan belum dilunasi sesuai jadwal penagihan panitia.
              </li>
              <li>
                <strong>Pembayaran terlambat:</strong> Apabila pembayaran diterima setelah pesanan dibatalkan atau kedaluwarsa, status pesanan masuk ke peninjauan panitia (LATE_PAYMENT_NEEDS_REVIEW) untuk disesuaikan dengan sisa kursi atau proses pengembalian manual oleh bendahara panitia.
              </li>
              <li>
                <strong>Kursi bebas (free seating):</strong> Tempat duduk diatur secara kursi bebas di dalam ruang teater, kecuali baris prioritas bagi orang tua, lansia, dan penyandang disabilitas yang diatur petugas lapangan.
              </li>
            </ol>

            <div className="mt-10 flex flex-wrap gap-3">
              <Link href="/pesan" className="pb-btn-primary text-sm no-underline">
                Lanjut ke Pesan Tiket
              </Link>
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
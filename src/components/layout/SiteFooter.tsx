import React from "react";
import Link from "next/link";
import {
  ColorfulBatikRibbon,
  FooterCornerFlourish,
} from "@/components/nusantara/NusantaraOrnaments";
import type { EventMeta, EventPhase, ThemeTokens } from "@/types/domain";

interface SiteFooterProps {
  eventMeta: EventMeta;
  eventPhase: EventPhase;
  themeTokens: ThemeTokens;
}

/**
 * Dark Textured Editorial Footer locked to Kayu Panggung (#16110D) + Krem Lontar (#FAF6EE)
 * WCAG AAA contrast, accented by a colorful Nusantara Batik top ribbon and corner flourishes.
 */
export function SiteFooter({ eventMeta, eventPhase }: SiteFooterProps) {
  const waDigits = eventMeta.contact_wa.replace(/\D/g, "");
  const waHref = waDigits ? `https://wa.me/${waDigits}` : null;

  return (
    <footer
      className="relative overflow-hidden border-t"
      style={{
        backgroundColor: "#16110D",
        borderColor: "rgba(224, 169, 56, 0.35)",
        color: "#FAF6EE",
      }}
    >
      {/* Colorful 5-hue Batik Tumpal/Wajik woven top border */}
      <ColorfulBatikRibbon />

      {/* Ornate Nusantara botanical/batik flourishes tucked cleanly in bottom corners */}
      <FooterCornerFlourish side="left" />
      <FooterCornerFlourish side="right" />

      <div className="relative z-10 mx-auto max-w-[1380px] pb-[max(3rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-12 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(4rem,env(safe-area-inset-left))] lg:pr-[max(4rem,env(safe-area-inset-right))]">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Brand & panitia identity */}
          <div className="min-w-0 md:col-span-5">
            <p
              className="font-display text-3xl font-bold tracking-tight"
              style={{ color: "#FAF6EE" }}
              translate="no"
            >
              {eventMeta.event_name}
            </p>
            <p className="mt-1.5 text-sm font-semibold" style={{ color: "#E0A938" }}>
              {eventMeta.school_name}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed" style={{ color: "#D2C5B0" }}>
              {eventMeta.tagline}
            </p>
          </div>

          {/* Direct Navigation */}
          <div className="min-w-0 md:col-span-3">
            <p className="font-display text-lg font-bold" style={{ color: "#E0A938" }}>
              Tautan Utama
            </p>
            <nav aria-label="Tautan footer" className="mt-3 flex flex-col gap-1">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center text-sm no-underline underline-offset-4 transition-colors hover:text-[#E0A938] hover:underline"
                style={{ color: "#FAF6EE" }}
              >
                Beranda
              </Link>
              <Link
                href="/#etalase-pementasan"
                className="inline-flex min-h-[44px] items-center text-sm no-underline underline-offset-4 transition-colors hover:text-[#E0A938] hover:underline"
                style={{ color: "#FAF6EE" }}
              >
                Etalase 5 Pementasan
              </Link>
              {eventPhase !== "TEASER" ? (
                <Link
                  href="/lacak"
                  className="inline-flex min-h-[44px] items-center text-sm font-semibold no-underline underline-offset-4 transition-colors hover:text-[#FAF6EE] hover:underline"
                  style={{ color: "#E0A938" }}
                >
                  Cek &amp; Unduh Tiket
                </Link>
              ) : null}
              {eventPhase === "SALES" || eventPhase === "SHOWDAY" ? (
                <Link
                  href="/pesan"
                  className="inline-flex min-h-[44px] items-center text-sm no-underline underline-offset-4 transition-colors hover:text-[#E0A938] hover:underline"
                  style={{ color: "#FAF6EE" }}
                >
                  Pesan Tiket
                </Link>
              ) : null}
            </nav>
          </div>

          {/* Contacts & Legal */}
          <div className="min-w-0 md:col-span-4">
            <p className="font-display text-lg font-bold" style={{ color: "#E0A938" }}>
              Kontak Panitia &amp; Akses
            </p>
            <div className="mt-3 flex flex-col gap-1 text-sm">
              {eventMeta.contact_email ? (
                <a
                  href={`mailto:${eventMeta.contact_email}`}
                  className="inline-flex min-h-[44px] items-center break-all underline underline-offset-4 transition-colors hover:text-[#E0A938]"
                  style={{ color: "#FAF6EE" }}
                >
                  {eventMeta.contact_email}
                </a>
              ) : null}
              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center underline underline-offset-4 transition-colors hover:text-[#E0A938]"
                  style={{ color: "#FAF6EE" }}
                >
                  WhatsApp Resmi Panitia
                </a>
              ) : null}
              {eventMeta.contact_ig ? (
                <span className="inline-flex min-h-[44px] items-center break-words" style={{ color: "#D2C5B0" }}>
                  Instagram: {eventMeta.contact_ig}
                </span>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <Link
                  href="/ketentuan"
                  className="inline-flex min-h-[44px] items-center underline underline-offset-4 transition-colors hover:text-[#FAF6EE]"
                  style={{ color: "#D2C5B0" }}
                >
                  Syarat &amp; Ketentuan
                </Link>
                <Link
                  href="/privasi"
                  className="inline-flex min-h-[44px] items-center underline underline-offset-4 transition-colors hover:text-[#FAF6EE]"
                  style={{ color: "#D2C5B0" }}
                >
                  Kebijakan Privasi
                </Link>
                <Link
                  href="/masuk"
                  className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4 transition-colors hover:text-[#FAF6EE]"
                  style={{ color: "#E0A938" }}
                >
                  Portal Panitia &amp; Loket
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div
          className="mt-10 border-t pt-5 text-xs leading-relaxed"
          style={{
            borderColor: "rgba(210, 197, 176, 0.22)",
            color: "#D2C5B0",
          }}
        >
          <p>
            Privasi Penonton (H+30): Nomor WhatsApp, alamat email, dan bukti transfer penonton disimpan secara terproteksi dan dijadwalkan untuk dihapus serta dianonimkan pada H+30 setelah acara berakhir.
          </p>
        </div>
      </div>
    </footer>
  );
}

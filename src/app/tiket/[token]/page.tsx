import React from "react";
import { notFound } from "next/navigation";
import { getOrderByAccessToken } from "@/lib/services/ticketing";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { TicketViewClient } from "@/components/tickets/TicketViewClient";
import type { RegionThemeKey } from "@/types/domain";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "E-Ticket Pribadi",
};

export default async function PersonalTicketPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const [ticketData, siteBundle] = await Promise.all([
    getOrderByAccessToken(token),
    getPublicSiteBundle(),
  ]);

  if (!ticketData) {
    notFound();
  }

  const { order, proofs, supportedShow } = ticketData;
  const { settings, shows } = siteBundle;
  const matchedSupportedShow = supportedShow
    ? shows.find((s) => s.id === supportedShow.id) ?? null
    : null;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 lg:py-12">
            <div className="mb-6">
              <h1 className="font-display text-3xl font-bold sm:text-4xl">
                E-Ticket &amp; Status Pesanan
              </h1>
              <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
                Simpan halaman ini atau unduh E-Ticket ke galeri HP Anda untuk akses cepat tanpa sinyal di lokasi acara.
              </p>
            </div>

            <TicketViewClient
              order={{
                id: order.id,
                bookingCode: order.bookingCode,
                accessToken: order.accessToken,
                buyerName: order.buyerName,
                buyerCategory: order.buyerCategory,
                quantity: order.quantity,
                subtotalIdr: order.subtotalIdr,
                feeIdr: order.feeIdr,
                uniqueCodeIdr: order.uniqueCodeIdr,
                totalIdr: order.totalIdr,
                paymentMethod: order.paymentMethod,
                status: order.status,
                pgPaymentUrl: order.pgPaymentUrl,
                pgExpiresAt: order.pgExpiresAt?.toISOString() ?? null,
                cancellationReason: order.cancellationReason,
                paidAt: order.paidAt?.toISOString() ?? null,
                redeemedAt: order.redeemedAt?.toISOString() ?? null,
                createdAt: order.createdAt.toISOString(),
                entitlementSnapshot: {
                  product_name: order.entitlementSnapshot.product_name,
                  session_names: order.entitlementSnapshot.session_names,
                },
              }}
              proofs={proofs.map((p) => ({
                id: p.id,
                reviewStatus: p.reviewStatus,
                reviewNote: p.reviewNote,
                uploadedAt: p.uploadedAt.toISOString(),
              }))}
              supportedShow={
                supportedShow
                  ? {
                      className: supportedShow.className,
                      title: supportedShow.title,
                      posterUrl: matchedSupportedShow?.posterUrl ?? "",
                      regionThemeKey: supportedShow.regionThemeKey as RegionThemeKey,
                    }
                  : null
              }
              eventMeta={settings.eventMeta}
              paymentConfig={settings.paymentConfig}
            />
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

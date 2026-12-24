import React from "react";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { showSessions, siteSettings } from "@/db/schema";
import {
  getOrderByAccessToken,
  processPaymentWebhookEvent,
} from "@/lib/services/ticketing";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import {
  normalizePaymentConfig,
  resolveManualContactsForShows,
} from "@/lib/services/payment-config";
import { checkMayarInvoiceStatus } from "@/lib/services/payment-gateway";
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

  let { order, supportedShow } = ticketData;
  const { settings, shows } = siteBundle;

  // If buyer just returned from Mayar.id checkout, verify payment status live on page load
  if (
    order.status === "PENDING_PG" &&
    order.pgReference &&
    order.entitlementSnapshot.qris_provider === "MAYAR" &&
    order.entitlementSnapshot.mayar_invoice_id
  ) {
    const db = await getDb();
    const [rawSettings] = await db.select().from(siteSettings).limit(1);
    const fullCfg = normalizePaymentConfig(rawSettings?.paymentConfig);
    const mayarStatus = await checkMayarInvoiceStatus({
      mayarInvoiceId: order.entitlementSnapshot.mayar_invoice_id,
      paymentConfig: fullCfg,
    });
    if (mayarStatus === "PAID" || mayarStatus === "EXPIRED" || mayarStatus === "FAILED") {
      await processPaymentWebhookEvent({
        pgReference: order.pgReference,
        eventStatus: mayarStatus,
        grossAmountIdr: order.totalIdr,
        provider: "MAYAR",
      });
      const refreshed = await getOrderByAccessToken(token);
      if (refreshed) {
        order = refreshed.order;
        supportedShow = refreshed.supportedShow;
      }
    }
  }

  // Match Narahubung specifically to the drama/class chosen by the buyer
  const chosenShowId = order.supportedShowId ?? order.entitlementSnapshot.selected_show_id ?? null;
  let targetShowIds: string[] = chosenShowId ? [chosenShowId] : [];
  if (targetShowIds.length === 0) {
    const sessionIds = order.entitlementSnapshot.session_ids ?? [];
    if (sessionIds.length > 0) {
      const db = await getDb();
      const sessRows = await db
        .select({ showId: showSessions.showId })
        .from(showSessions)
        .where(inArray(showSessions.id, sessionIds));
      targetShowIds = sessRows
        .map((r) => r.showId)
        .filter((id): id is string => Boolean(id));
    }
  }

  const classContacts = resolveManualContactsForShows(
    settings.paymentConfig,
    targetShowIds,
    shows.map((s) => ({ id: s.id, className: s.className, title: s.title }))
  );

  const matchedShow = chosenShowId
    ? shows.find((s) => s.id === chosenShowId) ?? null
    : supportedShow
      ? shows.find((s) => s.id === supportedShow.id) ?? null
      : null;

  const selectedDrama = matchedShow
    ? {
        className: matchedShow.className,
        title: matchedShow.title,
        posterUrl: matchedShow.posterUrl,
        regionThemeKey: matchedShow.regionThemeKey as RegionThemeKey,
      }
    : order.entitlementSnapshot.selected_class_name && order.entitlementSnapshot.selected_show_title
      ? {
          className: order.entitlementSnapshot.selected_class_name,
          title: order.entitlementSnapshot.selected_show_title,
          posterUrl: "",
          regionThemeKey: "soga" as RegionThemeKey,
        }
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
              selectedDrama={selectedDrama}
              classContacts={classContacts}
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

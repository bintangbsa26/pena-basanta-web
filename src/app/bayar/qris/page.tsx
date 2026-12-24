import React from "react";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, shows, siteSettings } from "@/db/schema";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import {
  normalizePaymentConfig,
  resolveManualContactsForShows,
  sanitizePublicPaymentConfig,
} from "@/lib/services/payment-config";
import {
  buildPlaceholderMerchantQris,
  generateDynamicQris,
  parseQrisPayload,
} from "@/lib/services/qris";
import { verifyQrisPageSignature } from "@/lib/services/payment-gateway";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { QrisPayClient } from "@/components/checkout/QrisPayClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pembayaran QRIS",
};

export default async function QrisPayPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; token?: string; mode?: string; sig?: string }>;
}) {
  const sp = await searchParams;
  if (!sp.ref || !sp.token || !sp.sig) {
    notFound();
  }

  const mode = sp.mode === "static" ? "static" : "dynamic";
  const db = await getDb();

  const [[order], [rawSettings], allShows, siteBundle] = await Promise.all([
    db.select().from(bookingOrders).where(eq(bookingOrders.pgReference, sp.ref)).limit(1),
    db.select().from(siteSettings).limit(1),
    db.select().from(shows).orderBy(asc(shows.sortOrder)),
    getPublicSiteBundle(),
  ]);

  if (!order || order.accessToken !== sp.token) {
    notFound();
  }

  if (!verifyQrisPageSignature(sp.ref, order.totalIdr, mode, sp.sig)) {
    notFound();
  }

  const showRefs = allShows.map((s) => ({ id: s.id, className: s.className, title: s.title }));
  const fullConfig = normalizePaymentConfig(rawSettings?.paymentConfig, showRefs);
  const publicConfig = sanitizePublicPaymentConfig(rawSettings?.paymentConfig, showRefs);
  const qrisCfg = fullConfig.qris_config!;

  let dynamicQrisString: string | null = null;
  let merchantName = qrisCfg.qris_merchant_name || siteBundle.settings.eventMeta.event_name;
  let merchantCity = qrisCfg.qris_merchant_city || "Indonesia";
  let merchantNmid = qrisCfg.qris_nmid || "";
  const autoVerify = Boolean(order.entitlementSnapshot.qris_auto_verify);

  if (mode === "dynamic") {
    const providerPayload = order.entitlementSnapshot.qris_payload?.trim();
    if (providerPayload) {
      dynamicQrisString = providerPayload;
      const parsedProv = parseQrisPayload(providerPayload);
      if (parsedProv.valid) {
        merchantName = parsedProv.merchantName || merchantName;
        merchantCity = parsedProv.merchantCity || merchantCity;
        merchantNmid = parsedProv.nmid || merchantNmid;
      }
    } else {
      const rawPayload = qrisCfg.qris_static_payload?.trim();
      const parsedRaw = rawPayload ? parseQrisPayload(rawPayload) : null;
      const basePayload =
        rawPayload && parsedRaw?.valid
          ? rawPayload
          : buildPlaceholderMerchantQris(
              qrisCfg.qris_merchant_name || "PANITIA PENA BASANTA",
              qrisCfg.qris_merchant_city || "INDONESIA",
              qrisCfg.qris_nmid || "ID1026000000001"
            );

      if (parsedRaw?.valid) {
        merchantName = parsedRaw.merchantName || merchantName;
        merchantCity = parsedRaw.merchantCity || merchantCity;
        merchantNmid = parsedRaw.nmid || merchantNmid;
      }
      dynamicQrisString = generateDynamicQris(basePayload, order.totalIdr);
    }
  }

  const chosenShowId = order.supportedShowId ?? order.entitlementSnapshot.selected_show_id ?? null;
  const matchedShow = chosenShowId ? showRefs.find((s) => s.id === chosenShowId) ?? null : null;
  const selectedDramaLabel = matchedShow
    ? `${matchedShow.className} — ${matchedShow.title}`
    : order.entitlementSnapshot.selected_class_name && order.entitlementSnapshot.selected_show_title
      ? `${order.entitlementSnapshot.selected_class_name} — ${order.entitlementSnapshot.selected_show_title}`
      : null;

  const classContacts = resolveManualContactsForShows(
    publicConfig,
    chosenShowId ? [chosenShowId] : [],
    showRefs
  );

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader
        eventMeta={siteBundle.settings.eventMeta}
        eventPhase={siteBundle.settings.eventPhase}
      />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={siteBundle.settings.themeTokens.motif}
          intensity={siteBundle.settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 lg:py-12">
            <QrisPayClient
              pgReference={sp.ref}
              accessToken={sp.token}
              mode={mode}
              bookingCode={order.bookingCode}
              buyerName={order.buyerName}
              productName={order.entitlementSnapshot.product_name}
              selectedDramaLabel={selectedDramaLabel}
              quantity={order.quantity}
              totalIdr={order.totalIdr}
              status={order.status}
              expiresAtIso={order.pgExpiresAt?.toISOString() ?? null}
              dynamicQrisString={dynamicQrisString}
              staticQrisImageUrl={publicConfig.qris_config?.qris_static_image_url || ""}
              merchantName={merchantName}
              merchantCity={merchantCity}
              merchantNmid={merchantNmid}
              qrisInstructions={publicConfig.qris_config?.qris_instructions || ""}
              allowManualSwitch={Boolean(publicConfig.qris_config?.allow_manual_switch)}
              autoVerify={autoVerify}
              hasMayar={Boolean(
                publicConfig.qris_config?.mayar_enabled &&
                  publicConfig.qris_config?.mayar_configured
              )}
              hasStaticFallback={Boolean(
                publicConfig.qris_config?.qris_static_enabled &&
                  publicConfig.qris_config?.qris_static_image_url
              )}
              hasDynamicFallback={Boolean(publicConfig.qris_config?.qris_dynamic_enabled)}
              manualTransferEnabled={publicConfig.manual_transfer_enabled}
              classContacts={classContacts}
            />
          </div>
        </EditorialPageFrame>
      </main>
      <SiteFooter
        eventMeta={siteBundle.settings.eventMeta}
        eventPhase={siteBundle.settings.eventPhase}
        themeTokens={siteBundle.settings.themeTokens}
      />
    </div>
  );
}

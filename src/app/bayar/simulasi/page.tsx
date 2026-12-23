import React from "react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders } from "@/db/schema";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { SandboxPayClient } from "@/components/checkout/SandboxPayClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pembayaran Otomatis",
};

export default async function SandboxPayPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; token?: string; sig?: string }>;
}) {
  const sp = await searchParams;
  if (!sp.ref || !sp.token || !sp.sig) {
    notFound();
  }

  const db = await getDb();
  const [[order], { settings }] = await Promise.all([
    db.select().from(bookingOrders).where(eq(bookingOrders.pgReference, sp.ref)).limit(1),
    getPublicSiteBundle(),
  ]);

  if (!order || order.accessToken !== sp.token) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <SandboxPayClient
              pgReference={sp.ref}
              accessToken={sp.token}
              sig={sp.sig}
              bookingCode={order.bookingCode}
              buyerName={order.buyerName}
              totalIdr={order.totalIdr}
              status={order.status}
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

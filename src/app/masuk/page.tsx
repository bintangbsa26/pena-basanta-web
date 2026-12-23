import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/security/auth";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { EditorialPageFrame } from "@/components/nusantara/NusantaraOrnaments";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Masuk Panitia & Loket",
};

export default async function MasukPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === "SUPER_ADMIN" ? "/admin" : "/loket");
  }

  const { settings } = await getPublicSiteBundle();

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader eventMeta={settings.eventMeta} eventPhase={settings.eventPhase} />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <EditorialPageFrame
          pattern={settings.themeTokens.motif}
          intensity={settings.themeTokens.motif_intensity}
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-8">
            <LoginClient />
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
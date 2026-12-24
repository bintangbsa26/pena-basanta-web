import { asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, pageSections, showSessions, shows, siteSettings, ticketProducts } from "@/db/schema";
import { sanitizePublicPaymentConfig } from "./payment-config";

export async function getPublicSiteBundle(options?: { previewDraft?: boolean }) {
  const db = await getDb();
  const [settingsRows, sectionRows, showRows, productRows, sessionRows] = await Promise.all([
    db.select().from(siteSettings).limit(1),
    db.select().from(pageSections).orderBy(asc(pageSections.sortOrder)),
    db.select().from(shows).orderBy(asc(shows.sortOrder)),
    db.select().from(ticketProducts).where(eq(ticketProducts.isActive, true)),
    db.select().from(showSessions),
  ]);

  const settings = settingsRows[0];
  if (!settings) {
    throw new Error("Site settings not initialized.");
  }

  // Barometer strictly counts PAID & REDEEMED orders only (immune to unpaid spam!)
  const supportRows = await db
    .select({
      supportedShowId: bookingOrders.supportedShowId,
      tickets: sql<number>`COALESCE(SUM(${bookingOrders.quantity}), 0)::int`,
    })
    .from(bookingOrders)
    .where(inArray(bookingOrders.status, ["PAID", "REDEEMED"]))
    .groupBy(bookingOrders.supportedShowId);

  const supportMap = new Map<string, number>();
  let totalPaidTickets = 0;
  for (const r of supportRows) {
    const qty = Number(r.tickets) || 0;
    totalPaidTickets += qty;
    if (r.supportedShowId) {
      supportMap.set(r.supportedShowId, qty);
    }
  }

  const redeemedRes = await db
    .select({
      tickets: sql<number>`COALESCE(SUM(${bookingOrders.quantity}), 0)::int`,
    })
    .from(bookingOrders)
    .where(eq(bookingOrders.status, "REDEEMED"));
  const totalRedeemedTickets = Number(redeemedRes[0]?.tickets ?? 0);

  const barometer = showRows.map((s) => ({
    showId: s.id,
    slug: s.slug,
    className: s.className,
    title: s.title,
    regionThemeKey: s.regionThemeKey,
    paidTickets: supportMap.get(s.id) ?? 0,
  }));

  const sections = sectionRows.map((s) => ({
    id: s.id,
    sectionKey: s.sectionKey,
    sortOrder: s.sortOrder,
    isVisible: s.isVisible,
    content: options?.previewDraft ? s.contentDraft : s.contentPublished,
  }));

  const activeSkuTypes = Array.from(new Set(productRows.map((p) => p.skuType)));
  const totalCapacity = sessionRows.reduce((sum, s) => sum + s.physicalCapacity, 0);

  const showRefs = showRows.map((s) => ({ id: s.id, className: s.className, title: s.title }));

  return {
    settings: {
      id: settings.id,
      eventPhase: settings.eventPhase,
      themeMode: settings.themeMode,
      themeTokens: settings.themeTokens,
      paymentConfig: sanitizePublicPaymentConfig(settings.paymentConfig, showRefs),
      eventMeta: settings.eventMeta,
    },
    sections,
    shows: showRows,
    barometer,
    verifiedStats: {
      totalPaidTickets,
      totalRedeemedTickets,
      totalCapacity,
      activeSkuTypes,
    },
  };
}

export async function getShowBySlug(slug: string) {
  const db = await getDb();
  const [showRows, allShows, settingsRows] = await Promise.all([
    db.select().from(shows).where(eq(shows.slug, slug)).limit(1),
    db.select().from(shows).orderBy(asc(shows.sortOrder)),
    db.select().from(siteSettings).limit(1),
  ]);

  const show = showRows[0] ?? null;
  return {
    show,
    otherShows: allShows.filter((s) => s.slug !== slug),
    settings: settingsRows[0] ?? null,
  };
}

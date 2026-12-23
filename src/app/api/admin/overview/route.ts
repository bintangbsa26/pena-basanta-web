import { NextResponse } from "next/server";
import { desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  auditLogs,
  bookingOrders,
  showSessions,
  siteSettings,
  teaserSubscribers,
} from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();

    const [settingsRows, sessions, statusBreakdown, subscriberCount, recentLogs] =
      await Promise.all([
        db.select().from(siteSettings).limit(1),
        db.select().from(showSessions),
        db
          .select({
            status: bookingOrders.status,
            ordersCount: sql<number>`COUNT(*)::int`,
            ticketsCount: sql<number>`COALESCE(SUM(${bookingOrders.quantity}), 0)::int`,
            revenueIdr: sql<number>`COALESCE(SUM(${bookingOrders.totalIdr}), 0)::int`,
          })
          .from(bookingOrders)
          .groupBy(bookingOrders.status),
        db.select({ total: sql<number>`COUNT(*)::int` }).from(teaserSubscribers),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15),
      ]);

    const byStatus = new Map(statusBreakdown.map((r) => [r.status, r]));

    const paidOrders =
      Number(byStatus.get("PAID")?.ordersCount ?? 0) +
      Number(byStatus.get("REDEEMED")?.ordersCount ?? 0);
    const paidTickets =
      Number(byStatus.get("PAID")?.ticketsCount ?? 0) +
      Number(byStatus.get("REDEEMED")?.ticketsCount ?? 0);
    const paidRevenueIdr =
      Number(byStatus.get("PAID")?.revenueIdr ?? 0) +
      Number(byStatus.get("REDEEMED")?.revenueIdr ?? 0);
    const redeemedTickets = Number(byStatus.get("REDEEMED")?.ticketsCount ?? 0);
    const pendingManualOrders = Number(byStatus.get("PENDING_MANUAL")?.ordersCount ?? 0);
    const reservedOnsiteOrders = Number(byStatus.get("RESERVED_ONSITE")?.ordersCount ?? 0);
    const reservedOnsiteTickets = Number(byStatus.get("RESERVED_ONSITE")?.ticketsCount ?? 0);
    const latePaymentOrders = Number(byStatus.get("LATE_PAYMENT_NEEDS_REVIEW")?.ordersCount ?? 0);

    const totalCapacity = sessions.reduce((acc, s) => acc + s.physicalCapacity, 0);
    const totalBooked = sessions.reduce((acc, s) => acc + s.bookedCount, 0);

    return NextResponse.json({
      settings: settingsRows[0] ?? null,
      metrics: {
        totalCapacity,
        totalBooked,
        remainingCapacity: Math.max(0, totalCapacity - totalBooked),
        paidOrders,
        paidTickets,
        paidRevenueIdr,
        redeemedTickets,
        pendingManualOrders,
        reservedOnsiteOrders,
        reservedOnsiteTickets,
        latePaymentOrders,
        teaserSubscribersCount: Number(subscriberCount[0]?.total ?? 0),
      },
      sessions,
      recentLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

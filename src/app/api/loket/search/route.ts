import { NextResponse } from "next/server";
import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, users } from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["SUPER_ADMIN", "LOKET_STAFF"]);
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();

    const db = await getDb();

    // Personal cashier summary for the logged-in staff member (RBAC scoped)
    const cashRows = await db
      .select({
        ordersCount: sql<number>`COUNT(*)::int`,
        ticketsCount: sql<number>`COALESCE(SUM(${bookingOrders.quantity}), 0)::int`,
        totalIdr: sql<number>`COALESCE(SUM(${bookingOrders.totalIdr}), 0)::int`,
      })
      .from(bookingOrders)
      .where(
        sql`${bookingOrders.approvedBy} = ${actor.id}::uuid AND ${bookingOrders.paymentMethod} = 'PAY_AT_SCHOOL' AND ${bookingOrders.status} IN ('PAID', 'REDEEMED')`
      );

    const redeemedByMeRows = await db
      .select({
        ordersCount: sql<number>`COUNT(*)::int`,
        wristbandsCount: sql<number>`COALESCE(SUM(${bookingOrders.quantity}), 0)::int`,
      })
      .from(bookingOrders)
      .where(eq(bookingOrders.redeemedBy, actor.id));

    if (!q) {
      const recent = await db
        .select()
        .from(bookingOrders)
        .orderBy(desc(bookingOrders.createdAt))
        .limit(12);

      const staffIds = Array.from(
        new Set(recent.map((r) => r.redeemedBy).filter((v): v is string => Boolean(v)))
      );
      const staffMap = new Map<string, string>();
      if (staffIds.length > 0) {
        const staffRows = await db.select({ id: users.id, fullName: users.fullName }).from(users);
        for (const s of staffRows) staffMap.set(s.id, s.fullName);
      }

      return NextResponse.json({
        results: recent.map((o) => ({
          id: o.id,
          bookingCode: o.bookingCode,
          buyerName: o.buyerName,
          buyerCategory: o.buyerCategory,
          quantity: o.quantity,
          totalIdr: o.totalIdr,
          paymentMethod: o.paymentMethod,
          status: o.status,
          entitlementSnapshot: o.entitlementSnapshot,
          paidAt: o.paidAt,
          redeemedAt: o.redeemedAt,
          redeemedByName: o.redeemedBy ? staffMap.get(o.redeemedBy) ?? "Petugas Loket" : null,
          createdAt: o.createdAt,
        })),
        personalSummary: {
          staffName: actor.fullName,
          onsiteCollectedOrders: Number(cashRows[0]?.ordersCount ?? 0),
          onsiteCollectedTickets: Number(cashRows[0]?.ticketsCount ?? 0),
          onsiteCollectedIdr: Number(cashRows[0]?.totalIdr ?? 0),
          redeemedOrders: Number(redeemedByMeRows[0]?.ordersCount ?? 0),
          redeemedWristbands: Number(redeemedByMeRows[0]?.wristbandsCount ?? 0),
        },
      });
    }

    const pattern = `%${q}%`;
    const matched = await db
      .select()
      .from(bookingOrders)
      .where(
        or(
          ilike(bookingOrders.bookingCode, pattern),
          ilike(bookingOrders.buyerName, pattern)
        )
      )
      .orderBy(desc(bookingOrders.createdAt))
      .limit(25);

    const staffRows = await db.select({ id: users.id, fullName: users.fullName }).from(users);
    const staffMap = new Map(staffRows.map((s) => [s.id, s.fullName]));

    return NextResponse.json({
      results: matched.map((o) => ({
        id: o.id,
        bookingCode: o.bookingCode,
        buyerName: o.buyerName,
        buyerCategory: o.buyerCategory,
        quantity: o.quantity,
        totalIdr: o.totalIdr,
        paymentMethod: o.paymentMethod,
        status: o.status,
        entitlementSnapshot: o.entitlementSnapshot,
        paidAt: o.paidAt,
        redeemedAt: o.redeemedAt,
        redeemedByName: o.redeemedBy ? staffMap.get(o.redeemedBy) ?? "Petugas Loket" : null,
        createdAt: o.createdAt,
      })),
      personalSummary: {
        staffName: actor.fullName,
        onsiteCollectedOrders: Number(cashRows[0]?.ordersCount ?? 0),
        onsiteCollectedTickets: Number(cashRows[0]?.ticketsCount ?? 0),
        onsiteCollectedIdr: Number(cashRows[0]?.totalIdr ?? 0),
        redeemedOrders: Number(redeemedByMeRows[0]?.ordersCount ?? 0),
        redeemedWristbands: Number(redeemedByMeRows[0]?.wristbandsCount ?? 0),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

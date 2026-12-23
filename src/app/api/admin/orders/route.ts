import { NextResponse } from "next/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders, paymentProofs, shows } from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { createSignedProofQuery } from "@/lib/security/crypto";
import { handleApiError } from "@/lib/http";
import type { OrderStatus, PaymentMethod } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const url = new URL(request.url);
    const status = url.searchParams.get("status")?.trim() as OrderStatus | undefined;
    const method = url.searchParams.get("method")?.trim() as PaymentMethod | undefined;
    const q = (url.searchParams.get("q") ?? "").trim();

    const db = await getDb();
    const conditions = [];
    if (status && status !== ("ALL" as unknown)) {
      conditions.push(eq(bookingOrders.status, status));
    }
    if (method && method !== ("ALL" as unknown)) {
      conditions.push(eq(bookingOrders.paymentMethod, method));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(bookingOrders.bookingCode, pattern),
          ilike(bookingOrders.buyerName, pattern),
          ilike(bookingOrders.buyerPhone, pattern),
          ilike(bookingOrders.buyerEmail, pattern)
        )
      );
    }

    const orders = await db
      .select()
      .from(bookingOrders)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(bookingOrders.createdAt))
      .limit(200);

    const [allProofs, allShows, dupHashes] = await Promise.all([
      db.select().from(paymentProofs).orderBy(desc(paymentProofs.uploadedAt)),
      db.select({ id: shows.id, className: shows.className, title: shows.title }).from(shows),
      db
        .select({
          sha: paymentProofs.fileSha256,
          orderCount: sql<number>`COUNT(DISTINCT ${paymentProofs.bookingOrderId})::int`,
        })
        .from(paymentProofs)
        .groupBy(paymentProofs.fileSha256),
    ]);

    const showMap = new Map(allShows.map((s) => [s.id, s]));
    const dupHashSet = new Set(
      dupHashes.filter((d) => Number(d.orderCount) > 1).map((d) => d.sha)
    );

    const proofsByOrder = new Map<string, typeof allProofs>();
    for (const p of allProofs) {
      const arr = proofsByOrder.get(p.bookingOrderId) ?? [];
      arr.push(p);
      proofsByOrder.set(p.bookingOrderId, arr);
    }

    const enriched = orders.map((order) => {
      const orderProofs = (proofsByOrder.get(order.id) ?? []).map((p) => {
        const { exp, sig } = createSignedProofQuery(p.id, 300);
        return {
          id: p.id,
          reviewStatus: p.reviewStatus,
          reviewNote: p.reviewNote,
          uploadedAt: p.uploadedAt,
          fileSizeBytes: p.fileSizeBytes,
          isPurged: p.privateObjectPath === "[PURGED_H30]",
          isDuplicateReceipt: dupHashSet.has(p.fileSha256),
          signedUrl:
            p.privateObjectPath === "[PURGED_H30]"
              ? null
              : `/api/admin/proofs/${p.id}?exp=${exp}&sig=${sig}`,
        };
      });

      const supportedShow = order.supportedShowId ? showMap.get(order.supportedShowId) ?? null : null;

      return {
        ...order,
        supportedShow,
        proofs: orderProofs,
      };
    });

    return NextResponse.json({ orders: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

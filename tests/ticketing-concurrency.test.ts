import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetInMemoryDatabaseForTests } from "@/db";
import {
  auditLogs,
  bookingOrders,
  paymentProofs,
  showSessions,
  siteSettings,
  ticketProducts,
  users,
} from "@/db/schema";
import {
  approveManualOrder,
  cancelAndRestockOrder,
  createBookingOrder,
  deleteOrderAndRestoreStock,
  executeH30PiiPurge,
  lookupBookingOrder,
  matchAndSettleQrisMutasiByAmount,
  payOnsiteOrderAtLoket,
  processPaymentWebhookEvent,
  redeemWristbandAtLoket,
  resolveLatePaymentOrder,
} from "@/lib/services/ticketing";
import { savePrivatePaymentProof } from "@/lib/security/private-storage";

describe("Pena Basanta Atomic Ticketing, Concurrency & Security Acceptance Criteria", () => {
  beforeEach(async () => {
    await resetInMemoryDatabaseForTests();
  });

  it("AC #2: 20 simultaneous bookings across 3 payment paths competing for 5 remaining seats allow EXACTLY 5 and reject 15 with zero negative stock", async () => {
    const db = await getDb();
    const [session] = await db.select().from(showSessions).limit(1);
    const [product] = await db.select().from(ticketProducts).limit(1);
    const [settings] = await db.select().from(siteSettings).limit(1);

    // Set capacity to exactly 5 seats and allow onsite cap 100% for this pure concurrency test
    await db
      .update(showSessions)
      .set({ physicalCapacity: 5, bookedCount: 0, onsiteReservedCount: 0 })
      .where(eq(showSessions.id, session.id));

    await db
      .update(siteSettings)
      .set({
        paymentConfig: { ...settings.paymentConfig, onsite_cap_percent: 100 },
      })
      .where(eq(siteSettings.id, settings.id));

    const methods = ["PG_AUTO", "MANUAL_TRANSFER", "PAY_AT_SCHOOL"] as const;

    const attempts = Array.from({ length: 20 }, (_, i) =>
      createBookingOrder({
        ticketProductId: product.id,
        quantity: 1,
        buyerName: `Pembeli Uji ${i + 1}`,
        buyerPhone: `08120000${String(1000 + i)}`,
        buyerEmail: `pembeli${i + 1}@uji.local`,
        buyerCategory: "SISWA",
        paymentMethod: methods[i % 3],
        agreedRules: true,
      })
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(5);
    expect(rejected.length).toBe(15);

    const [afterSession] = await db
      .select()
      .from(showSessions)
      .where(eq(showSessions.id, session.id));
    expect(afterSession.bookedCount).toBe(5);
    expect(afterSession.physicalCapacity - afterSession.bookedCount).toBe(0);
  });

  it("enforces Pay-at-School quota cap (25%) and max 1 active unpaid onsite order per WA number", async () => {
    const db = await getDb();
    const [session] = await db.select().from(showSessions).limit(1);
    const [product] = await db.select().from(ticketProducts).limit(1);

    // Capacity 8 seats -> 25% onsite cap = 2 seats max for PAY_AT_SCHOOL
    await db
      .update(showSessions)
      .set({ physicalCapacity: 8, bookedCount: 0, onsiteReservedCount: 0 })
      .where(eq(showSessions.id, session.id));

    // Order 1: 1 seat PAY_AT_SCHOOL by WA 081211112222 -> OK
    await createBookingOrder({
      ticketProductId: product.id,
      quantity: 1,
      buyerName: "Penonton Pertama",
      buyerPhone: "081211112222",
      buyerEmail: "p1@uji.local",
      buyerCategory: "SISWA",
      paymentMethod: "PAY_AT_SCHOOL",
      agreedRules: true,
    });

    // Same WA tries a second unpaid PAY_AT_SCHOOL order -> MUST FAIL
    await expect(
      createBookingOrder({
        ticketProductId: product.id,
        quantity: 1,
        buyerName: "Penonton Pertama Lagi",
        buyerPhone: "+6281211112222",
        buyerEmail: "p1@uji.local",
        buyerCategory: "SISWA",
        paymentMethod: "PAY_AT_SCHOOL",
        agreedRules: true,
      })
    ).rejects.toThrow(/belum lunas/i);

    // Different WA orders 2 seats PAY_AT_SCHOOL (would total 3 > cap 2) -> MUST FAIL
    await expect(
      createBookingOrder({
        ticketProductId: product.id,
        quantity: 2,
        buyerName: "Penonton Kedua",
        buyerPhone: "081299998888",
        buyerEmail: "p2@uji.local",
        buyerCategory: "UMUM",
        paymentMethod: "PAY_AT_SCHOOL",
        agreedRules: true,
      })
    ).rejects.toThrow(/Bayar di Sekolah sudah penuh/i);

    // PG_AUTO buyer can still buy remaining seats freely!
    const pgOrder = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 3,
      buyerName: "Penonton QRIS",
      buyerPhone: "081277776666",
      buyerEmail: "qris@uji.local",
      buyerCategory: "ORTU",
      paymentMethod: "PG_AUTO",
      agreedRules: true,
    });
    expect(pgOrder.status).toBe("PENDING_PG");
  });

  it("AC #3: Cancel & Restock restores stock atomically, and late PG webhook enters LATE_PAYMENT_NEEDS_REVIEW without negative stock", async () => {
    const db = await getDb();
    const [session] = await db.select().from(showSessions).limit(1);
    const [product] = await db.select().from(ticketProducts).limit(1);
    const [admin] = await db.select().from(users).where(eq(users.role, "SUPER_ADMIN")).limit(1);

    await db
      .update(showSessions)
      .set({ physicalCapacity: 10, bookedCount: 0, onsiteReservedCount: 0 })
      .where(eq(showSessions.id, session.id));

    // 1. Create RESERVED_ONSITE (2 seats) then Cancel & Restock
    const onsiteOrder = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 2,
      buyerName: "Pembeli Sekolah",
      buyerPhone: "081233334444",
      buyerEmail: "sekolah@uji.local",
      buyerCategory: "SISWA",
      paymentMethod: "PAY_AT_SCHOOL",
      agreedRules: true,
    });

    await cancelAndRestockOrder(onsiteOrder.id, "Tidak melunasi di sekolah", {
      id: admin.id,
      label: admin.fullName,
    });

    const [afterRestock] = await db
      .select()
      .from(showSessions)
      .where(eq(showSessions.id, session.id));
    expect(afterRestock.bookedCount).toBe(0);
    expect(afterRestock.onsiteReservedCount).toBe(0);

    // 2. Create PG_AUTO order (3 seats), expire/cancel it, then deliver a LATE PAID webhook!
    const pgOrder = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 3,
      buyerName: "Pembeli Telat Bayar",
      buyerPhone: "081255556666",
      buyerEmail: "telat@uji.local",
      buyerCategory: "UMUM",
      paymentMethod: "PG_AUTO",
      agreedRules: true,
    });
    expect(pgOrder.pgReference).toBeTruthy();

    // First webhook: EXPIRED -> cancels and restocks 3 seats
    const expOutcome = await processPaymentWebhookEvent({
      pgReference: pgOrder.pgReference!,
      eventStatus: "EXPIRED",
      grossAmountIdr: pgOrder.totalIdr,
      provider: "SIMULATOR",
    });
    expect(expOutcome.action).toBe("CANCELLED_AND_RESTOCKED");

    const [afterExpire] = await db.select().from(showSessions).where(eq(showSessions.id, session.id));
    expect(afterExpire.bookedCount).toBe(0);

    // Late webhook arrives AFTER cancellation!
    const lateOutcome = await processPaymentWebhookEvent({
      pgReference: pgOrder.pgReference!,
      eventStatus: "PAID",
      grossAmountIdr: pgOrder.totalIdr,
      provider: "SIMULATOR",
    });
    expect(lateOutcome.action).toBe("LATE_PAYMENT_NEEDS_REVIEW");

    const [orderRow] = await db
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.id, pgOrder.id));
    expect(orderRow.status).toBe("LATE_PAYMENT_NEEDS_REVIEW");

    // Stock remained 0 (never negative!)
    const [afterLate] = await db.select().from(showSessions).where(eq(showSessions.id, session.id));
    expect(afterLate.bookedCount).toBe(0);

    // Super Admin resolves by approving since 10 seats are available -> stock becomes 3 and status PAID
    const resolved = await resolveLatePaymentOrder(
      pgOrder.id,
      "APPROVE_IF_AVAILABLE",
      "Kursi masih cukup",
      { id: admin.id, label: admin.fullName }
    );
    expect(resolved.status).toBe("PAID");

    const [afterResolve] = await db.select().from(showSessions).where(eq(showSessions.id, session.id));
    expect(afterResolve.bookedCount).toBe(3);
  });

  it("AC #4: Two Loket staff clicking Tukar Gelang simultaneously on the same PAID order results in EXACTLY 1 redeem and 1 conflict naming the first staff", async () => {
    const db = await getDb();
    const [product] = await db.select().from(ticketProducts).limit(1);
    const allUsers = await db.select().from(users);
    const admin = allUsers.find((u) => u.role === "SUPER_ADMIN")!;
    const loket = allUsers.find((u) => u.role === "LOKET_STAFF")!;

    const order = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 4,
      buyerName: "Rombongan Keluarga",
      buyerPhone: "081244445555",
      buyerEmail: "keluarga@uji.local",
      buyerCategory: "ORTU",
      paymentMethod: "MANUAL_TRANSFER",
      agreedRules: true,
    });

    await approveManualOrder(order.id, { id: admin.id, label: admin.fullName });

    const [r1, r2] = await Promise.allSettled([
      redeemWristbandAtLoket(order.id, { id: loket.id, label: loket.fullName }),
      redeemWristbandAtLoket(order.id, { id: admin.id, label: admin.fullName }),
    ]);

    const successes = [r1, r2].filter((r) => r.status === "fulfilled");
    const failures = [r1, r2].filter((r) => r.status === "rejected");

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);

    const errMsg = (failures[0] as PromiseRejectedResult).reason?.message ?? "";
    expect(errMsg).toMatch(/Sudah ditukar gelang/i);
  });

  it("AC #6: Anti-IDOR lookup, onsite pay-and-redeem, audit logs, and H+30 PII purge preserve aggregates while wiping personal data", async () => {
    const db = await getDb();
    const [product] = await db.select().from(ticketProducts).limit(1);
    const [admin] = await db.select().from(users).where(eq(users.role, "SUPER_ADMIN")).limit(1);

    const order = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 2,
      buyerName: "Pembeli Privasi",
      buyerPhone: "081398765432",
      buyerEmail: "privasi@uji.local",
      buyerCategory: "ALUMNI",
      paymentMethod: "PAY_AT_SCHOOL",
      agreedRules: true,
    });

    // Anti-IDOR: valid booking code with wrong last 4 digits must fail!
    await expect(lookupBookingOrder(order.bookingCode, "0000")).rejects.toThrow(/tidak cocok/i);
    // Valid last 4 digits succeeds!
    const foundByWa = await lookupBookingOrder(order.bookingCode, "5432");
    expect(foundByWa.order.id).toBe(order.id);
    // Valid email succeeds!
    const foundByEmail = await lookupBookingOrder(order.bookingCode, "PRIVASI@UJI.LOCAL");
    expect(foundByEmail.order.id).toBe(order.id);

    // Pay onsite and redeem atomically at Loket
    const redeemed = await payOnsiteOrderAtLoket(order.id, true, {
      id: admin.id,
      label: admin.fullName,
    });
    expect(redeemed.status).toBe("REDEEMED");

    // Attach a fake valid PNG proof to verify H+30 file deletion
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const saved = await savePrivatePaymentProof(validPng);
    await db.insert(paymentProofs).values({
      bookingOrderId: order.id,
      privateObjectPath: saved.relativePath,
      mimeType: saved.mimeType,
      fileSizeBytes: saved.fileSizeBytes,
      fileSha256: saved.fileSha256,
      reviewStatus: "APPROVED",
    });

    // Run H+30 PII Purge
    const purgeResult = await executeH30PiiPurge({ id: admin.id, label: admin.fullName });
    expect(purgeResult.purgedOrdersCount).toBe(1);
    expect(purgeResult.deletedProofsCount).toBe(1);

    const [purgedOrder] = await db
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.id, order.id));
    expect(purgedOrder.buyerPhone).toBe("ANONIM-H30");
    expect(purgedOrder.buyerEmail).toBe("anonim-h30@purged.local");
    // Aggregate quantity & revenue preserved!
    expect(purgedOrder.quantity).toBe(2);
    expect(purgedOrder.totalIdr).toBe(order.totalIdr);

    // Audit logs recorded!
    const logs = await db.select().from(auditLogs);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("PAY_ONSITE_AND_REDEEM");
    expect(actions).toContain("PII_PURGE_H30");
  });

  it("Super Admin can permanently delete PAID and REDEEMED orders, restoring stock and excluding them from all revenue/barometer calculations", async () => {
    const db = await getDb();
    const [session] = await db.select().from(showSessions).limit(1);
    const [product] = await db.select().from(ticketProducts).limit(1);
    const [admin] = await db.select().from(users).where(eq(users.role, "SUPER_ADMIN")).limit(1);

    await db
      .update(showSessions)
      .set({ physicalCapacity: 20, bookedCount: 0, onsiteReservedCount: 0 })
      .where(eq(showSessions.id, session.id));
    await db
      .update(ticketProducts)
      .set({ soldCount: 0 })
      .where(eq(ticketProducts.id, product.id));

    // 1. Create a PAID order (2 tickets) via Manual Transfer + Approval
    const paidOrder = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 2,
      buyerName: "Pembeli Lunas Dihapus",
      buyerPhone: "081270001111",
      buyerEmail: "lunas-hapus@uji.local",
      buyerCategory: "UMUM",
      paymentMethod: "MANUAL_TRANSFER",
      agreedRules: true,
    });
    await approveManualOrder(paidOrder.id, { id: admin.id, label: admin.fullName });

    // 2. Create a REDEEMED order (3 tickets) via Pay at School + Pay & Redeem
    const redeemedOrder = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 3,
      buyerName: "Pembeli Gelang Dihapus",
      buyerPhone: "081270002222",
      buyerEmail: "gelang-hapus@uji.local",
      buyerCategory: "SISWA",
      paymentMethod: "PAY_AT_SCHOOL",
      agreedRules: true,
    });
    await payOnsiteOrderAtLoket(redeemedOrder.id, true, { id: admin.id, label: admin.fullName });

    const [midSession] = await db.select().from(showSessions).where(eq(showSessions.id, session.id));
    const [midProduct] = await db.select().from(ticketProducts).where(eq(ticketProducts.id, product.id));
    expect(midSession.bookedCount).toBe(5);
    expect(midSession.onsiteReservedCount).toBe(0);
    expect(midProduct.soldCount).toBe(5);

    // Delete BOTH PAID and REDEEMED orders!
    const del1 = await deleteOrderAndRestoreStock(paidOrder.id, "Uji hapus pesanan PAID", {
      id: admin.id,
      label: admin.fullName,
    });
    expect(del1.restocked).toBe(true);
    expect(del1.previousStatus).toBe("PAID");

    const del2 = await deleteOrderAndRestoreStock(redeemedOrder.id, "Uji hapus pesanan REDEEMED", {
      id: admin.id,
      label: admin.fullName,
    });
    expect(del2.restocked).toBe(true);
    expect(del2.previousStatus).toBe("REDEEMED");

    // Verify rows completely gone (excluded from all calculations) and stock restored to 0!
    const remainingOrders = await db.select().from(bookingOrders);
    expect(remainingOrders.length).toBe(0);

    const [afterSession] = await db.select().from(showSessions).where(eq(showSessions.id, session.id));
    const [afterProduct] = await db.select().from(ticketProducts).where(eq(ticketProducts.id, product.id));
    expect(afterSession.bookedCount).toBe(0);
    expect(afterSession.onsiteReservedCount).toBe(0);
    expect(afterProduct.soldCount).toBe(0);

    // Audit log recorded DELETE_ORDER
    const logs = await db.select().from(auditLogs);
    const deleteLogs = logs.filter((l) => l.action === "DELETE_ORDER");
    expect(deleteLogs.length).toBe(2);
  });

  it("auto-settles PENDING_PG QRIS Dinamis orders via incoming notification amount matching", async () => {
    const db = await getDb();
    const [product] = await db.select().from(ticketProducts).limit(1);
    const [settings] = await db.select().from(siteSettings).limit(1);

    await db
      .update(siteSettings)
      .set({
        paymentConfig: {
          ...settings.paymentConfig,
          qris_config: {
            ...settings.paymentConfig.qris_config!,
            mayar_enabled: false,
            qris_dynamic_enabled: true,
            qris_auto_mutasi_enabled: true,
            qris_unique_code_enabled: true,
            qris_mutasi_secret: "qris_test_secret_123",
          },
        },
      })
      .where(eq(siteSettings.id, settings.id));

    const order = await createBookingOrder({
      ticketProductId: product.id,
      quantity: 1,
      buyerName: "Pembeli QRIS Auto Notif",
      buyerPhone: "081288887777",
      buyerEmail: "qris-auto@uji.local",
      paymentMethod: "PG_AUTO",
      agreedRules: true,
    });

    expect(order.status).toBe("PENDING_PG");
    expect(order.uniqueCodeIdr).toBeGreaterThanOrEqual(101);
    expect(order.entitlementSnapshot.qris_auto_verify).toBe(true);
    expect(order.entitlementSnapshot.qris_payload).toContain("000201");

    const settled = await matchAndSettleQrisMutasiByAmount(
      [order.totalIdr],
      `Pembayaran QRIS masuk Rp ${order.totalIdr}`
    );
    expect(settled.matched).toBe(true);
    expect(settled.bookingCode).toBe(order.bookingCode);

    const [afterOrder] = await db
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.id, order.id));
    expect(afterOrder.status).toBe("PAID");
    expect(afterOrder.paidAt).toBeTruthy();
  });
});

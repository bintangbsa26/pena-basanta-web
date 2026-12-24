import crypto from "crypto";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb, withDbTransaction } from "@/db";
import {
  bookingOrders,
  paymentProofs,
  showSessions,
  shows,
  siteSettings,
  ticketProductSessions,
  ticketProducts,
  users,
} from "@/db/schema";
import { generateAccessToken, generateBookingCode } from "@/lib/security/crypto";
import { normalizeIndonesianPhone, sanitizePlainText } from "@/lib/security/sanitize";
import { deletePrivatePaymentProof } from "@/lib/security/private-storage";
import { createPaymentGatewayInvoice, type VerifiedWebhookEvent } from "./payment-gateway";
import { normalizePaymentConfig, sanitizePublicPaymentConfig } from "./payment-config";
import { sendBookingEmail } from "./email";
import { writeAuditLog, type AuditActor } from "./audit";
import { formatOrderStatusLabel } from "@/lib/format";
import type {
  BuyerCategory,
  EntitlementSnapshot,
  OrderStatus,
  PaymentConfig,
  PaymentMethod,
} from "@/types/domain";

export class TicketingError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, status = 400, code = "TICKETING_ERROR", details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface PublicTicketProductView {
  id: string;
  name: string;
  description: string;
  skuType: string;
  priceIdr: number;
  maxPerOrder: number;
  isActive: boolean;
  remainingQuota: number;
  totalCapacity: number;
  onsiteRemainingQuota: number;
  isSoldOut: boolean;
  isLowStock: boolean;
  sessions: Array<{
    id: string;
    showId: string | null;
    sessionName: string;
    physicalCapacity: number;
    bookedCount: number;
    onsiteReservedCount: number;
  }>;
}

export async function getPublicTicketCatalog(): Promise<{
  products: PublicTicketProductView[];
  paymentConfig: PaymentConfig;
  eventPhase: string;
}> {
  const db = await getDb();
  const [[settings], allShows] = await Promise.all([
    db.select().from(siteSettings).limit(1),
    db.select().from(shows),
  ]);
  if (!settings) {
    throw new TicketingError("Konfigurasi situs belum tersedia.", 500, "NO_SETTINGS");
  }

  const showRefs = allShows.map((s) => ({ id: s.id, className: s.className, title: s.title }));
  const publicPaymentConfig = sanitizePublicPaymentConfig(settings.paymentConfig, showRefs);

  const now = new Date();
  const activeProducts = await db
    .select()
    .from(ticketProducts)
    .where(eq(ticketProducts.isActive, true));

  const links = await db.select().from(ticketProductSessions);
  const allSessions = await db.select().from(showSessions);
  const sessionMap = new Map(allSessions.map((s) => [s.id, s]));

  const capPct = Math.max(0, Math.min(100, publicPaymentConfig.onsite_cap_percent));

  const products: PublicTicketProductView[] = activeProducts
    .filter((p) => {
      if (p.salesStartAt && p.salesStartAt > now) return false;
      if (p.salesEndAt && p.salesEndAt < now) return false;
      return true;
    })
    .map((product) => {
      const linkedSessionIds = links
        .filter((l) => l.ticketProductId === product.id)
        .map((l) => l.showSessionId);
      const linkedSessions = linkedSessionIds
        .map((id) => sessionMap.get(id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      const sessionRemainings = linkedSessions.map((s) =>
        Math.max(0, s.physicalCapacity - s.bookedCount)
      );
      const minSessionRemaining =
        sessionRemainings.length > 0 ? Math.min(...sessionRemainings) : 0;

      const productRemaining =
        product.productQuota !== null
          ? Math.max(0, product.productQuota - product.soldCount)
          : minSessionRemaining;

      const remainingQuota = Math.min(minSessionRemaining, productRemaining);
      const totalCapacity =
        linkedSessions.length > 0
          ? Math.min(...linkedSessions.map((s) => s.physicalCapacity))
          : 0;

      const onsiteRemainings = linkedSessions.map((s) => {
        const capCount = Math.floor((s.physicalCapacity * capPct) / 100);
        return Math.max(0, Math.min(s.physicalCapacity - s.bookedCount, capCount - s.onsiteReservedCount));
      });
      const onsiteRemainingQuota =
        onsiteRemainings.length > 0
          ? Math.min(remainingQuota, Math.min(...onsiteRemainings))
          : 0;

      return {
        id: product.id,
        name: product.name,
        description: product.description,
        skuType: product.skuType,
        priceIdr: product.priceIdr,
        maxPerOrder: Math.min(5, Math.max(1, product.maxPerOrder)),
        isActive: product.isActive,
        remainingQuota,
        totalCapacity,
        onsiteRemainingQuota,
        isSoldOut: remainingQuota <= 0,
        isLowStock: remainingQuota > 0 && remainingQuota <= Math.max(10, Math.ceil(totalCapacity * 0.15)),
        sessions: linkedSessions.map((s) => ({
          id: s.id,
          showId: s.showId,
          sessionName: s.sessionName,
          physicalCapacity: s.physicalCapacity,
          bookedCount: s.bookedCount,
          onsiteReservedCount: s.onsiteReservedCount,
        })),
      };
    });

  return {
    products,
    paymentConfig: publicPaymentConfig,
    eventPhase: settings.eventPhase,
  };
}

export interface CreateBookingInput {
  ticketProductId: string;
  quantity: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerCategory?: BuyerCategory;
  paymentMethod: PaymentMethod;
  supportedShowId?: string | null;
  agreedRules: boolean;
}

export function calculateOrderTotals(params: {
  unitPriceIdr: number;
  quantity: number;
  paymentMethod: PaymentMethod;
  paymentConfig: PaymentConfig;
}): { subtotalIdr: number; feeIdr: number; uniqueCodeIdr: number; totalIdr: number } {
  const subtotalIdr = params.unitPriceIdr * params.quantity;
  let feeIdr = 0;
  let uniqueCodeIdr = 0;

  if (
    params.paymentMethod === "PG_AUTO" &&
    params.paymentConfig.mdr_mode === "BUYER_PAYS"
  ) {
    feeIdr =
      Math.ceil((subtotalIdr * params.paymentConfig.mdr_percent) / 100) +
      params.paymentConfig.mdr_fixed_idr;
  }

  if (
    params.paymentMethod === "MANUAL_TRANSFER" &&
    params.paymentConfig.unique_code_enabled
  ) {
    uniqueCodeIdr = 101 + (crypto.randomBytes(2).readUInt16BE(0) % 798); // 101..898
  }

  // Add 3-digit unique code to direct QRIS (when Mayar is not active) so Auto-Notif HP
  // can unmistakably match incoming payment notifications by exact Rupiah nominal!
  if (
    params.paymentMethod === "PG_AUTO" &&
    (params.paymentConfig.qris_config?.qris_auto_mutasi_enabled ||
      params.paymentConfig.qris_config?.qris_unique_code_enabled)
  ) {
    const q = params.paymentConfig.qris_config;
    const hasMayar = Boolean(q?.mayar_enabled && (q.mayar_api_key?.trim() || process.env.MAYAR_API_KEY));
    if (!hasMayar) {
      uniqueCodeIdr = 101 + (crypto.randomBytes(2).readUInt16BE(0) % 798); // 101..898
    }
  }

  return {
    subtotalIdr,
    feeIdr,
    uniqueCodeIdr,
    totalIdr: subtotalIdr + feeIdr + uniqueCodeIdr,
  };
}

export async function createBookingOrder(input: CreateBookingInput) {
  if (!input.agreedRules) {
    throw new TicketingError(
      "Anda wajib menyetujui aturan pemesanan dan penukaran gelang.",
      400,
      "RULES_NOT_AGREED"
    );
  }

  const cleanName = sanitizePlainText(input.buyerName, 120);
  if (cleanName.length < 3) {
    throw new TicketingError("Nama lengkap pemesan minimal 3 karakter.", 400, "INVALID_NAME");
  }

  const normalizedPhone = normalizeIndonesianPhone(input.buyerPhone);
  if (!normalizedPhone) {
    throw new TicketingError(
      "Nomor WhatsApp tidak valid. Gunakan format Indonesia seperti 081234567890 atau +6281234567890.",
      400,
      "INVALID_PHONE"
    );
  }

  const cleanEmail = input.buyerEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new TicketingError("Format alamat email tidak valid.", 400, "INVALID_EMAIL");
  }

  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 5) {
    throw new TicketingError("Jumlah tiket per pesanan minimal 1 dan maksimal 5.", 400, "INVALID_QTY");
  }

  const created = await withDbTransaction(async (tx) => {
    const [settings] = await tx.select().from(siteSettings).limit(1);
    if (!settings) {
      throw new TicketingError("Pengaturan acara belum tersedia.", 500, "NO_SETTINGS");
    }

    if (settings.eventPhase !== "SALES" && settings.eventPhase !== "SHOWDAY") {
      throw new TicketingError(
        settings.eventPhase === "TEASER"
          ? "Penjualan tiket belum dibuka. Daftar pengingat rilis agar mendapat kabar lebih dulu."
          : "Penjualan tiket telah ditutup karena acara sudah berakhir.",
        409,
        "PHASE_CLOSED"
      );
    }

    const payCfg = normalizePaymentConfig(settings.paymentConfig);
    if (input.paymentMethod === "PG_AUTO" && !payCfg.pg_auto_enabled) {
      throw new TicketingError("Pembayaran otomatis QRIS sedang tidak aktif.", 400, "PAYMENT_DISABLED");
    }
    if (input.paymentMethod === "MANUAL_TRANSFER" && !payCfg.manual_transfer_enabled) {
      throw new TicketingError("Transfer manual sedang tidak aktif.", 400, "PAYMENT_DISABLED");
    }
    if (input.paymentMethod === "PAY_AT_SCHOOL" && !payCfg.pay_at_school_enabled) {
      throw new TicketingError("Jalur Bayar di Sekolah sedang ditutup oleh panitia.", 400, "PAYMENT_DISABLED");
    }

    // Lock ticket_product row FOR UPDATE
    const productLockRes = await tx.execute(
      sql`SELECT id, name, sku_type, price_idr, max_per_order, product_quota, sold_count, is_active, sales_start_at, sales_end_at
          FROM ticket_products
          WHERE id = ${input.ticketProductId}::uuid
          FOR UPDATE`
    );
    const productRow = productLockRes.rows[0] as
      | {
          id: string;
          name: string;
          sku_type: string;
          price_idr: number;
          max_per_order: number;
          product_quota: number | null;
          sold_count: number;
          is_active: boolean;
          sales_start_at: string | null;
          sales_end_at: string | null;
        }
      | undefined;

    if (!productRow || !productRow.is_active) {
      throw new TicketingError("Produk tiket tidak ditemukan atau sudah tidak aktif.", 404, "PRODUCT_NOT_FOUND");
    }

    const now = new Date();
    if (productRow.sales_start_at && new Date(productRow.sales_start_at) > now) {
      throw new TicketingError("Periode penjualan produk tiket ini belum dimulai.", 409, "SALES_NOT_STARTED");
    }
    if (productRow.sales_end_at && new Date(productRow.sales_end_at) < now) {
      throw new TicketingError("Periode penjualan produk tiket ini telah berakhir.", 409, "SALES_ENDED");
    }

    const maxAllowed = Math.min(5, Number(productRow.max_per_order) || 5);
    if (input.quantity > maxAllowed) {
      throw new TicketingError(`Maksimal ${maxAllowed} tiket per transaksi untuk produk ini.`, 400, "MAX_QTY_EXCEEDED");
    }

    if (
      productRow.product_quota !== null &&
      Number(productRow.sold_count) + input.quantity > Number(productRow.product_quota)
    ) {
      throw new TicketingError(
        "Kuota tiket untuk kategori ini sudah habis atau tidak mencukupi jumlah pesanan Anda.",
        409,
        "OUT_OF_STOCK"
      );
    }

    // Limit active unpaid RESERVED_ONSITE orders per normalized WA number
    if (input.paymentMethod === "PAY_AT_SCHOOL") {
      const maxUnpaid = Math.max(1, payCfg.onsite_max_unpaid_per_wa ?? 1);
      const existingUnpaidOnsite = await tx
        .select({ id: bookingOrders.id, bookingCode: bookingOrders.bookingCode })
        .from(bookingOrders)
        .where(
          and(
            eq(bookingOrders.buyerPhone, normalizedPhone),
            eq(bookingOrders.status, "RESERVED_ONSITE")
          )
        );

      if (existingUnpaidOnsite.length >= maxUnpaid) {
        throw new TicketingError(
          `Nomor WhatsApp ini masih memiliki ${existingUnpaidOnsite.length} pesanan Bayar di Sekolah yang belum lunas (${existingUnpaidOnsite[0].bookingCode}). Lunasi pesanan sebelumnya atau pilih metode bayar lain.`,
          409,
          "ONSITE_LIMIT_REACHED",
          { existingBookingCode: existingUnpaidOnsite[0].bookingCode }
        );
      }
    }

    // Lock all linked show_sessions in deterministic UUID order (deadlock-free!)
    const sessionLockRes = await tx.execute(
      sql`SELECT ss.id, ss.session_name, ss.physical_capacity, ss.booked_count, ss.onsite_reserved_count
          FROM show_sessions ss
          INNER JOIN ticket_product_sessions tps ON tps.show_session_id = ss.id
          WHERE tps.ticket_product_id = ${productRow.id}::uuid
          ORDER BY ss.id ASC
          FOR UPDATE`
    );

    const lockedSessions = sessionLockRes.rows as Array<{
      id: string;
      session_name: string;
      physical_capacity: number;
      booked_count: number;
      onsite_reserved_count: number;
    }>;

    if (lockedSessions.length === 0) {
      throw new TicketingError("Produk tiket belum terhubung ke sesi pertunjukan.", 500, "NO_LINKED_SESSIONS");
    }

    const capPct = Math.max(0, Math.min(100, payCfg.onsite_cap_percent));

    for (const sess of lockedSessions) {
      const capacity = Number(sess.physical_capacity);
      const booked = Number(sess.booked_count);
      const onsiteReserved = Number(sess.onsite_reserved_count);

      if (booked + input.quantity > capacity) {
        throw new TicketingError(
          `Sisa kursi untuk "${sess.session_name}" tidak mencukupi (tersisa ${Math.max(0, capacity - booked)} tiket).`,
          409,
          "OUT_OF_STOCK"
        );
      }

      if (input.paymentMethod === "PAY_AT_SCHOOL") {
        const onsiteCapCount = Math.floor((capacity * capPct) / 100);
        if (onsiteReserved + input.quantity > onsiteCapCount) {
          throw new TicketingError(
            "Kuota khusus jalur Bayar di Sekolah sudah penuh. Silakan gunakan pembayaran otomatis atau transfer manual.",
            409,
            "ONSITE_CAP_REACHED"
          );
        }
      }
    }

    // Validate selected drama/show if provided (stored in supportedShowId & snapshot)
    let validSupportedShowId: string | null = null;
    let selectedClassName: string | null = null;
    let selectedShowTitle: string | null = null;
    if (input.supportedShowId) {
      const [showRow] = await tx
        .select({
          id: shows.id,
          className: shows.className,
          title: shows.title,
        })
        .from(shows)
        .where(eq(shows.id, input.supportedShowId))
        .limit(1);
      if (showRow) {
        validSupportedShowId = showRow.id;
        selectedClassName = showRow.className;
        selectedShowTitle = showRow.title;
      }
    }

    // Atomically deduct stock across every linked session + product
    for (const sess of lockedSessions) {
      if (input.paymentMethod === "PAY_AT_SCHOOL") {
        await tx
          .update(showSessions)
          .set({
            bookedCount: sql`${showSessions.bookedCount} + ${input.quantity}`,
            onsiteReservedCount: sql`${showSessions.onsiteReservedCount} + ${input.quantity}`,
          })
          .where(eq(showSessions.id, sess.id));
      } else {
        await tx
          .update(showSessions)
          .set({
            bookedCount: sql`${showSessions.bookedCount} + ${input.quantity}`,
          })
          .where(eq(showSessions.id, sess.id));
      }
    }

    await tx
      .update(ticketProducts)
      .set({
        soldCount: sql`${ticketProducts.soldCount} + ${input.quantity}`,
      })
      .where(eq(ticketProducts.id, productRow.id));

    const totals = calculateOrderTotals({
      unitPriceIdr: Number(productRow.price_idr),
      quantity: input.quantity,
      paymentMethod: input.paymentMethod,
      paymentConfig: payCfg,
    });

    const initialStatus =
      input.paymentMethod === "PG_AUTO"
        ? "PENDING_PG"
        : input.paymentMethod === "MANUAL_TRANSFER"
          ? "PENDING_MANUAL"
          : "RESERVED_ONSITE";

    const snapshot: EntitlementSnapshot = {
      product_name: productRow.name,
      sku_type: productRow.sku_type as EntitlementSnapshot["sku_type"],
      unit_price_idr: Number(productRow.price_idr),
      mdr_mode: payCfg.mdr_mode,
      session_ids: lockedSessions.map((s) => s.id),
      session_names: lockedSessions.map((s) => s.session_name),
      rules_version: "2026.1",
      selected_show_id: validSupportedShowId,
      selected_class_name: selectedClassName,
      selected_show_title: selectedShowTitle,
    };

    const bookingCode = generateBookingCode();
    const accessToken = generateAccessToken();

    const [inserted] = await tx
      .insert(bookingOrders)
      .values({
        bookingCode,
        accessToken,
        ticketProductId: productRow.id,
        supportedShowId: validSupportedShowId,
        entitlementSnapshot: snapshot,
        buyerName: cleanName,
        buyerPhone: normalizedPhone,
        buyerEmail: cleanEmail,
        buyerCategory: input.buyerCategory ?? "UMUM",
        quantity: input.quantity,
        subtotalIdr: totals.subtotalIdr,
        feeIdr: totals.feeIdr,
        uniqueCodeIdr: totals.uniqueCodeIdr,
        totalIdr: totals.totalIdr,
        paymentMethod: input.paymentMethod,
        status: initialStatus,
      })
      .returning();

    return {
      order: inserted,
      eventName: settings.eventMeta.event_name,
      paymentConfig: payCfg,
    };
  });

  // If PG_AUTO, create payment gateway / QRIS invoice outside the DB row lock (with automatic failover!)
  let finalOrder = created.order;
  if (finalOrder.paymentMethod === "PG_AUTO") {
    try {
      const invoice = await createPaymentGatewayInvoice({
        orderId: finalOrder.id,
        bookingCode: finalOrder.bookingCode,
        accessToken: finalOrder.accessToken,
        totalIdr: finalOrder.totalIdr,
        buyerName: finalOrder.buyerName,
        buyerEmail: finalOrder.buyerEmail,
        buyerPhone: finalOrder.buyerPhone,
        productName: finalOrder.entitlementSnapshot.product_name,
        paymentConfig: created.paymentConfig,
      });

      const db = await getDb();
      const updatedSnapshot: EntitlementSnapshot = {
        ...finalOrder.entitlementSnapshot,
        qris_provider: invoice.provider === "SIMULATOR" ? undefined : invoice.provider,
        qris_payload: invoice.qrString,
        qris_auto_verify: Boolean(invoice.autoVerify),
        mayar_invoice_id: invoice.mayarInvoiceId,
      };
      const [updated] = await db
        .update(bookingOrders)
        .set({
          pgReference: invoice.pgReference,
          pgPaymentUrl: invoice.paymentUrl,
          pgExpiresAt: invoice.expiresAt,
          entitlementSnapshot: updatedSnapshot,
        })
        .where(eq(bookingOrders.id, finalOrder.id))
        .returning();

      if (updated) finalOrder = updated;
    } catch (pgErr) {
      // Automatically release stock if PG invoice creation fails
      await cancelAndRestockOrder(
        finalOrder.id,
        "Gagal membuat tautan pembayaran otomatis di payment gateway",
        { id: null, label: "SYSTEM_PG_ROLLBACK" }
      );
      throw new TicketingError(
        pgErr instanceof Error
          ? pgErr.message
          : "Gagal menghubungkan ke Payment Gateway. Silakan coba lagi atau pilih metode lain.",
        502,
        "PG_INVOICE_FAILED"
      );
    }
  }

  // Send confirmation email (failures are logged and never block checkout)
  void sendBookingEmail({
    orderId: finalOrder.id,
    recipientEmail: finalOrder.buyerEmail,
    buyerName: finalOrder.buyerName,
    bookingCode: finalOrder.bookingCode,
    accessToken: finalOrder.accessToken,
    productName: finalOrder.entitlementSnapshot.product_name,
    quantity: finalOrder.quantity,
    totalIdr: finalOrder.totalIdr,
    statusLabel: formatOrderStatusLabel(finalOrder.status),
    eventName: created.eventName,
  });

  return finalOrder;
}

/**
 * Anti-IDOR self-service lookup: requires exact booking_code + (last 4 digits of WA OR exact email).
 * Always returns identical generic error when not found or verifier mismatches.
 */
export async function lookupBookingOrder(bookingCodeRaw: string, verifierRaw: string) {
  const code = bookingCodeRaw.trim().toUpperCase();
  const verifier = verifierRaw.trim();
  const genericError = new TicketingError(
    "Pesanan tidak ditemukan atau 4 digit terakhir WA / email tidak cocok.",
    404,
    "LOOKUP_MISMATCH"
  );

  if (!/^PB-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) || verifier.length < 4) {
    throw genericError;
  }

  const db = await getDb();
  const [order] = await db
    .select()
    .from(bookingOrders)
    .where(eq(bookingOrders.bookingCode, code))
    .limit(1);

  if (!order) {
    throw genericError;
  }

  const verifierDigits = verifier.replace(/\D/g, "");
  const matchedLast4 =
    verifierDigits.length === 4 && order.buyerPhone.endsWith(verifierDigits);
  const matchedEmail =
    verifier.includes("@") && verifier.toLowerCase() === order.buyerEmail.toLowerCase();

  if (!matchedLast4 && !matchedEmail) {
    throw genericError;
  }

  const proofs = await db
    .select({
      id: paymentProofs.id,
      reviewStatus: paymentProofs.reviewStatus,
      reviewNote: paymentProofs.reviewNote,
      uploadedAt: paymentProofs.uploadedAt,
    })
    .from(paymentProofs)
    .where(eq(paymentProofs.bookingOrderId, order.id))
    .orderBy(desc(paymentProofs.uploadedAt));

  return { order, proofs };
}

export async function getOrderByAccessToken(token: string) {
  if (!token || !/^[a-f0-9]{32}$/i.test(token)) {
    return null;
  }
  const db = await getDb();
  const [order] = await db
    .select()
    .from(bookingOrders)
    .where(eq(bookingOrders.accessToken, token))
    .limit(1);

  if (!order) return null;

  const proofs = await db
    .select({
      id: paymentProofs.id,
      reviewStatus: paymentProofs.reviewStatus,
      reviewNote: paymentProofs.reviewNote,
      uploadedAt: paymentProofs.uploadedAt,
    })
    .from(paymentProofs)
    .where(eq(paymentProofs.bookingOrderId, order.id))
    .orderBy(desc(paymentProofs.uploadedAt));

  let supportedShow: { id: string; className: string; title: string; regionThemeKey: string; slug: string } | null = null;
  if (order.supportedShowId) {
    const [s] = await db
      .select({
        id: shows.id,
        className: shows.className,
        title: shows.title,
        regionThemeKey: shows.regionThemeKey,
        slug: shows.slug,
      })
      .from(shows)
      .where(eq(shows.id, order.supportedShowId))
      .limit(1);
    supportedShow = s ?? null;
  }

  return { order, proofs, supportedShow };
}

/**
 * Atomic stock restock helper called inside a DB transaction.
 */
async function restockOrderInventoryTx(
  tx: Parameters<Parameters<typeof withDbTransaction>[0]>[0],
  order: {
    ticketProductId: string;
    quantity: number;
    paymentMethod: PaymentMethod;
    entitlementSnapshot: EntitlementSnapshot;
  }
) {
  const sessionIds = [...(order.entitlementSnapshot.session_ids ?? [])].sort();
  if (sessionIds.length > 0) {
    for (const sid of sessionIds) {
      if (order.paymentMethod === "PAY_AT_SCHOOL") {
        await tx
          .update(showSessions)
          .set({
            bookedCount: sql`GREATEST(0, ${showSessions.bookedCount} - ${order.quantity})`,
            onsiteReservedCount: sql`GREATEST(0, ${showSessions.onsiteReservedCount} - ${order.quantity})`,
          })
          .where(eq(showSessions.id, sid));
      } else {
        await tx
          .update(showSessions)
          .set({
            bookedCount: sql`GREATEST(0, ${showSessions.bookedCount} - ${order.quantity})`,
          })
          .where(eq(showSessions.id, sid));
      }
    }
  }

  await tx
    .update(ticketProducts)
    .set({
      soldCount: sql`GREATEST(0, ${ticketProducts.soldCount} - ${order.quantity})`,
    })
    .where(eq(ticketProducts.id, order.ticketProductId));
}

export async function cancelAndRestockOrder(
  orderId: string,
  reason: string,
  actor: AuditActor
) {
  const cleanReason = sanitizePlainText(reason, 300) || "Dibatalkan oleh panitia";

  return withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, status, quantity, ticket_product_id, payment_method, entitlement_snapshot
          FROM booking_orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          status: string;
          quantity: number;
          ticket_product_id: string;
          payment_method: PaymentMethod;
          entitlement_snapshot: EntitlementSnapshot;
        }
      | undefined;

    if (!row) {
      throw new TicketingError("Pesanan tidak ditemukan.", 404, "ORDER_NOT_FOUND");
    }

    if (
      row.status !== "PENDING_PG" &&
      row.status !== "PENDING_MANUAL" &&
      row.status !== "RESERVED_ONSITE"
    ) {
      throw new TicketingError(
        `Pesanan berstatus "${formatOrderStatusLabel(row.status)}" tidak dapat dibatalkan dan di-restock.`,
        409,
        "INVALID_STATE_TRANSITION"
      );
    }

    await restockOrderInventoryTx(tx, {
      ticketProductId: row.ticket_product_id,
      quantity: Number(row.quantity),
      paymentMethod: row.payment_method,
      entitlementSnapshot: row.entitlement_snapshot,
    });

    const [updated] = await tx
      .update(bookingOrders)
      .set({
        status: "CANCELLED",
        cancellationReason: cleanReason,
        canceledBy: actor.id ?? null,
      })
      .where(eq(bookingOrders.id, orderId))
      .returning();

    await writeAuditLog(
      {
        actor,
        action: "CANCEL_RESTOCK",
        entityType: "booking_order",
        entityId: row.id,
        before: { status: row.status, bookingCode: row.booking_code },
        after: { status: "CANCELLED", reason: cleanReason, restockedQty: Number(row.quantity) },
      },
      tx
    );

    return updated;
  });
}

export async function bulkCancelAndRestockOrders(
  params: {
    status: "RESERVED_ONSITE" | "PENDING_MANUAL" | "PENDING_PG";
    createdBeforeIso: string;
    reason: string;
  },
  actor: AuditActor
): Promise<{ canceledCount: number; restockedTickets: number; canceledCodes: string[] }> {
  const cutoff = new Date(params.createdBeforeIso);
  if (Number.isNaN(cutoff.getTime())) {
    throw new TicketingError("Tanggal batas tidak valid.", 400, "INVALID_DATE");
  }
  const cleanReason = sanitizePlainText(params.reason, 300) || "Cancel & Restock massal oleh Super Admin";

  return withDbTransaction(async (tx) => {
    const candidates = await tx
      .select()
      .from(bookingOrders)
      .where(and(eq(bookingOrders.status, params.status), lt(bookingOrders.createdAt, cutoff)));

    let canceledCount = 0;
    let restockedTickets = 0;
    const canceledCodes: string[] = [];

    for (const order of candidates) {
      await restockOrderInventoryTx(tx, {
        ticketProductId: order.ticketProductId,
        quantity: order.quantity,
        paymentMethod: order.paymentMethod,
        entitlementSnapshot: order.entitlementSnapshot,
      });

      await tx
        .update(bookingOrders)
        .set({
          status: "CANCELLED",
          cancellationReason: cleanReason,
          canceledBy: actor.id ?? null,
        })
        .where(eq(bookingOrders.id, order.id));

      canceledCount += 1;
      restockedTickets += order.quantity;
      canceledCodes.push(order.bookingCode);
    }

    if (canceledCount > 0) {
      await writeAuditLog(
        {
          actor,
          action: "BULK_CANCEL_RESTOCK",
          entityType: "booking_order",
          entityId: `BULK:${params.status}`,
          before: { status: params.status, createdBefore: cutoff.toISOString() },
          after: { canceledCount, restockedTickets, canceledCodes, reason: cleanReason },
        },
        tx
      );
    }

    return { canceledCount, restockedTickets, canceledCodes };
  });
}

/**
 * Permanently deletes an order (including PAID and REDEEMED orders) so it is
 * completely excluded from revenue, barometer, attendance, and export calculations,
 * while atomically restoring seat/product stock if the order currently holds stock.
 */
export async function deleteOrderAndRestoreStock(
  orderId: string,
  reason: string,
  actor: AuditActor
) {
  const cleanReason =
    sanitizePlainText(reason, 300) ||
    "Pesanan dihapus permanen oleh Super Admin (tidak dihitung di rekap)";

  const result = await withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, status, quantity, total_idr, ticket_product_id, payment_method, entitlement_snapshot, buyer_name
          FROM booking_orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          status: OrderStatus;
          quantity: number;
          total_idr: number;
          ticket_product_id: string;
          payment_method: PaymentMethod;
          entitlement_snapshot: EntitlementSnapshot;
          buyer_name: string;
        }
      | undefined;

    if (!row) {
      throw new TicketingError("Pesanan tidak ditemukan.", 404, "ORDER_NOT_FOUND");
    }

    const quantity = Number(row.quantity);
    const statusHoldsStock =
      row.status === "PENDING_PG" ||
      row.status === "PENDING_MANUAL" ||
      row.status === "RESERVED_ONSITE" ||
      row.status === "PAID" ||
      row.status === "REDEEMED";

    if (statusHoldsStock) {
      const sessionIds = [...(row.entitlement_snapshot.session_ids ?? [])].sort();
      for (const sid of sessionIds) {
        await tx
          .update(showSessions)
          .set({
            bookedCount: sql`GREATEST(0, ${showSessions.bookedCount} - ${quantity})`,
            ...(row.status === "RESERVED_ONSITE"
              ? {
                  onsiteReservedCount: sql`GREATEST(0, ${showSessions.onsiteReservedCount} - ${quantity})`,
                }
              : {}),
          })
          .where(eq(showSessions.id, sid));
      }

      await tx
        .update(ticketProducts)
        .set({
          soldCount: sql`GREATEST(0, ${ticketProducts.soldCount} - ${quantity})`,
        })
        .where(eq(ticketProducts.id, row.ticket_product_id));
    }

    const proofs = await tx
      .select({
        id: paymentProofs.id,
        privateObjectPath: paymentProofs.privateObjectPath,
      })
      .from(paymentProofs)
      .where(eq(paymentProofs.bookingOrderId, orderId));

    await tx.delete(bookingOrders).where(eq(bookingOrders.id, orderId));

    await writeAuditLog(
      {
        actor,
        action: "DELETE_ORDER",
        entityType: "booking_order",
        entityId: row.id,
        before: {
          bookingCode: row.booking_code,
          buyerName: row.buyer_name,
          status: row.status,
          quantity,
          totalIdr: Number(row.total_idr),
          paymentMethod: row.payment_method,
        },
        after: {
          deleted: true,
          excludedFromCalculations: true,
          restockedQuantity: statusHoldsStock ? quantity : 0,
          reason: cleanReason,
        },
      },
      tx
    );

    return {
      id: row.id,
      bookingCode: row.booking_code,
      previousStatus: row.status,
      quantity,
      totalIdr: Number(row.total_idr),
      restocked: statusHoldsStock,
      proofPaths: proofs
        .map((p) => p.privateObjectPath)
        .filter((p) => p && p !== "[PURGED_H30]"),
    };
  });

  for (const relPath of result.proofPaths) {
    try {
      await deletePrivatePaymentProof(relPath);
    } catch {
      // Best-effort file cleanup after DB commit
    }
  }

  return result;
}

export async function approveManualOrder(orderId: string, actor: AuditActor) {
  const result = await withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, access_token, status, buyer_name, buyer_email, quantity, total_idr, entitlement_snapshot
          FROM booking_orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          access_token: string;
          status: string;
          buyer_name: string;
          buyer_email: string;
          quantity: number;
          total_idr: number;
          entitlement_snapshot: EntitlementSnapshot;
        }
      | undefined;

    if (!row) {
      throw new TicketingError("Pesanan tidak ditemukan.", 404, "ORDER_NOT_FOUND");
    }
    if (row.status !== "PENDING_MANUAL" && row.status !== "PENDING_PG") {
      throw new TicketingError(
        `Pesanan ini berstatus "${formatOrderStatusLabel(row.status)}", bukan menunggu verifikasi pembayaran.`,
        409,
        "INVALID_STATE_TRANSITION"
      );
    }

    const now = new Date();
    const [updated] = await tx
      .update(bookingOrders)
      .set({
        status: "PAID",
        paidAt: now,
        approvedBy: actor.id ?? null,
      })
      .where(eq(bookingOrders.id, orderId))
      .returning();

    await tx
      .update(paymentProofs)
      .set({ reviewStatus: "APPROVED", reviewNote: "Disetujui oleh Admin" })
      .where(and(eq(paymentProofs.bookingOrderId, orderId), eq(paymentProofs.reviewStatus, "PENDING")));

    await writeAuditLog(
      {
        actor,
        action: "APPROVE_PAYMENT",
        entityType: "booking_order",
        entityId: row.id,
        before: { status: row.status, bookingCode: row.booking_code },
        after: { status: "PAID", paidAt: now.toISOString() },
      },
      tx
    );

    const [settings] = await tx.select().from(siteSettings).limit(1);
    return { updated, eventName: settings?.eventMeta.event_name ?? "Pena Basanta" };
  });

  void sendBookingEmail({
    orderId: result.updated.id,
    recipientEmail: result.updated.buyerEmail,
    buyerName: result.updated.buyerName,
    bookingCode: result.updated.bookingCode,
    accessToken: result.updated.accessToken,
    productName: result.updated.entitlementSnapshot.product_name,
    quantity: result.updated.quantity,
    totalIdr: result.updated.totalIdr,
    statusLabel: formatOrderStatusLabel("PAID"),
    eventName: result.eventName,
  });

  return result.updated;
}

export async function rejectPaymentProofForReupload(
  orderId: string,
  note: string,
  actor: AuditActor
) {
  const cleanNote = sanitizePlainText(note, 300) || "Bukti transfer tidak terbaca atau nominal tidak sesuai. Mohon unggah ulang.";

  return withDbTransaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.id, orderId))
      .limit(1);
    if (!order || (order.status !== "PENDING_MANUAL" && order.status !== "PENDING_PG")) {
      throw new TicketingError("Pesanan bukan dalam status menunggu verifikasi bukti pembayaran.", 409, "INVALID_STATE");
    }

    await tx
      .update(paymentProofs)
      .set({ reviewStatus: "REJECTED", reviewNote: cleanNote })
      .where(and(eq(paymentProofs.bookingOrderId, orderId), eq(paymentProofs.reviewStatus, "PENDING")));

    await writeAuditLog(
      {
        actor,
        action: "REJECT_PROOF_REUPLOAD",
        entityType: "booking_order",
        entityId: order.id,
        before: { bookingCode: order.bookingCode, status: order.status },
        after: { reviewStatus: "REJECTED", reviewNote: cleanNote },
      },
      tx
    );

    return { orderId: order.id, reviewNote: cleanNote };
  });
}

/**
 * Handles verified PG webhooks (Midtrans / Xendit / Simulator) idempotently,
 * including LATE_PAYMENT_NEEDS_REVIEW protection when payment arrives after CANCELLED.
 */
export async function processPaymentWebhookEvent(event: VerifiedWebhookEvent) {
  const outcome = await withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, access_token, status, quantity, ticket_product_id, payment_method, buyer_name, buyer_email, total_idr, entitlement_snapshot
          FROM booking_orders
          WHERE pg_reference = ${event.pgReference}
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          access_token: string;
          status: string;
          quantity: number;
          ticket_product_id: string;
          payment_method: PaymentMethod;
          buyer_name: string;
          buyer_email: string;
          total_idr: number;
          entitlement_snapshot: EntitlementSnapshot;
        }
      | undefined;

    if (!row) {
      return { action: "NOT_FOUND" as const };
    }

    const actor: AuditActor = { id: null, label: `WEBHOOK_${event.provider}` };

    if (event.eventStatus === "PAID") {
      if (row.status === "PAID" || row.status === "REDEEMED") {
        return { action: "ALREADY_PAID" as const, orderId: row.id, bookingCode: row.booking_code };
      }

      if (row.status === "CANCELLED" || row.status === "LATE_PAYMENT_NEEDS_REVIEW") {
        // CRITICAL: Never decrement stock below 0! Escalate to LATE_PAYMENT_NEEDS_REVIEW!
        await tx
          .update(bookingOrders)
          .set({ status: "LATE_PAYMENT_NEEDS_REVIEW" })
          .where(eq(bookingOrders.id, row.id));

        await writeAuditLog(
          {
            actor,
            action: "LATE_PAYMENT_DETECTED",
            entityType: "booking_order",
            entityId: row.id,
            before: { status: row.status, bookingCode: row.booking_code },
            after: {
              status: "LATE_PAYMENT_NEEDS_REVIEW",
              pgReference: event.pgReference,
              grossAmountIdr: event.grossAmountIdr,
            },
          },
          tx
        );

        return {
          action: "LATE_PAYMENT_NEEDS_REVIEW" as const,
          orderId: row.id,
          bookingCode: row.booking_code,
        };
      }

      const now = new Date();
      await tx
        .update(bookingOrders)
        .set({ status: "PAID", paidAt: now })
        .where(eq(bookingOrders.id, row.id));

      await writeAuditLog(
        {
          actor,
          action: "PG_WEBHOOK_PAID",
          entityType: "booking_order",
          entityId: row.id,
          before: { status: row.status, bookingCode: row.booking_code },
          after: { status: "PAID", paidAt: now.toISOString(), pgReference: event.pgReference },
        },
        tx
      );

      const [settings] = await tx.select().from(siteSettings).limit(1);
      return {
        action: "MARKED_PAID" as const,
        orderId: row.id,
        bookingCode: row.booking_code,
        emailPayload: {
          orderId: row.id,
          recipientEmail: row.buyer_email,
          buyerName: row.buyer_name,
          bookingCode: row.booking_code,
          accessToken: row.access_token,
          productName: row.entitlement_snapshot.product_name,
          quantity: Number(row.quantity),
          totalIdr: Number(row.total_idr),
          statusLabel: formatOrderStatusLabel("PAID"),
          eventName: settings?.eventMeta.event_name ?? "Pena Basanta",
        },
      };
    }

    // EXPIRED or FAILED
    if (row.status === "PENDING_PG") {
      await restockOrderInventoryTx(tx, {
        ticketProductId: row.ticket_product_id,
        quantity: Number(row.quantity),
        paymentMethod: row.payment_method,
        entitlementSnapshot: row.entitlement_snapshot,
      });

      const reason =
        event.eventStatus === "EXPIRED"
          ? "Batas waktu pembayaran otomatis kedaluwarsa"
          : "Pembayaran otomatis ditolak atau dibatalkan";

      await tx
        .update(bookingOrders)
        .set({ status: "CANCELLED", cancellationReason: reason })
        .where(eq(bookingOrders.id, row.id));

      await writeAuditLog(
        {
          actor,
          action: "PG_WEBHOOK_CANCEL_RESTOCK",
          entityType: "booking_order",
          entityId: row.id,
          before: { status: row.status, bookingCode: row.booking_code },
          after: { status: "CANCELLED", reason, restockedQty: Number(row.quantity) },
        },
        tx
      );

      return { action: "CANCELLED_AND_RESTOCKED" as const, orderId: row.id, bookingCode: row.booking_code };
    }

    return { action: "IGNORED" as const, orderId: row.id, bookingCode: row.booking_code };
  });

  if (outcome.action === "MARKED_PAID" && outcome.emailPayload) {
    void sendBookingEmail(outcome.emailPayload);
  }

  return outcome;
}

export async function resolveLatePaymentOrder(
  orderId: string,
  resolution: "APPROVE_IF_AVAILABLE" | "CLOSE_MANUAL_REFUND",
  note: string,
  actor: AuditActor
) {
  const cleanNote = sanitizePlainText(note, 300);

  return withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, status, quantity, ticket_product_id, entitlement_snapshot
          FROM booking_orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          status: string;
          quantity: number;
          ticket_product_id: string;
          entitlement_snapshot: EntitlementSnapshot;
        }
      | undefined;

    if (!row || row.status !== "LATE_PAYMENT_NEEDS_REVIEW") {
      throw new TicketingError(
        "Pesanan tidak berada dalam status LATE_PAYMENT_NEEDS_REVIEW.",
        409,
        "INVALID_STATE"
      );
    }

    if (resolution === "CLOSE_MANUAL_REFUND") {
      const reason = cleanNote || "Kasus pembayaran terlambat ditutup setelah refund manual oleh panitia.";
      const [updated] = await tx
        .update(bookingOrders)
        .set({ status: "CANCELLED", cancellationReason: reason, canceledBy: actor.id ?? null })
        .where(eq(bookingOrders.id, orderId))
        .returning();

      await writeAuditLog(
        {
          actor,
          action: "LATE_PAYMENT_CLOSE_REFUND",
          entityType: "booking_order",
          entityId: row.id,
          before: { status: row.status },
          after: { status: "CANCELLED", note: reason },
        },
        tx
      );
      return updated;
    }

    // APPROVE_IF_AVAILABLE: lock sessions & verify stock before converting back to PAID
    const sessionIds = [...(row.entitlement_snapshot.session_ids ?? [])].sort();
    for (const sid of sessionIds) {
      const sRes = await tx.execute(
        sql`SELECT id, session_name, physical_capacity, booked_count
            FROM show_sessions WHERE id = ${sid}::uuid FOR UPDATE`
      );
      const sess = sRes.rows[0] as
        | { id: string; session_name: string; physical_capacity: number; booked_count: number }
        | undefined;
      if (!sess || Number(sess.booked_count) + Number(row.quantity) > Number(sess.physical_capacity)) {
        throw new TicketingError(
          "Kapasitas kursi sudah penuh sehingga tidak bisa meluluskan pembayaran terlambat. Gunakan opsi Tutup Kasus (Refund Manual).",
          409,
          "NO_STOCK_FOR_LATE_PAYMENT"
        );
      }
    }

    for (const sid of sessionIds) {
      await tx
        .update(showSessions)
        .set({ bookedCount: sql`${showSessions.bookedCount} + ${Number(row.quantity)}` })
        .where(eq(showSessions.id, sid));
    }

    await tx
      .update(ticketProducts)
      .set({ soldCount: sql`${ticketProducts.soldCount} + ${Number(row.quantity)}` })
      .where(eq(ticketProducts.id, row.ticket_product_id));

    const now = new Date();
    const [updated] = await tx
      .update(bookingOrders)
      .set({
        status: "PAID",
        paidAt: now,
        approvedBy: actor.id ?? null,
        cancellationReason: null,
      })
      .where(eq(bookingOrders.id, orderId))
      .returning();

    await writeAuditLog(
      {
        actor,
        action: "LATE_PAYMENT_APPROVED",
        entityType: "booking_order",
        entityId: row.id,
        before: { status: row.status },
        after: { status: "PAID", note: cleanNote, deductedQty: Number(row.quantity) },
      },
      tx
    );

    return updated;
  });
}

/**
 * Atomic wristband redemption at Loket Hari-H (anti double-redeem).
 */
export async function redeemWristbandAtLoket(orderId: string, actor: AuditActor) {
  return withDbTransaction(async (tx) => {
    const now = new Date();
    const updatedRows = await tx
      .update(bookingOrders)
      .set({
        status: "REDEEMED",
        redeemedAt: now,
        redeemedBy: actor.id ?? null,
      })
      .where(
        and(
          eq(bookingOrders.id, orderId),
          eq(bookingOrders.status, "PAID"),
          sql`${bookingOrders.redeemedAt} IS NULL`
        )
      )
      .returning();

    const redeemed = updatedRows[0];
    if (redeemed) {
      await writeAuditLog(
        {
          actor,
          action: "REDEEM_WRISTBAND",
          entityType: "booking_order",
          entityId: redeemed.id,
          before: { status: "PAID", bookingCode: redeemed.bookingCode },
          after: {
            status: "REDEEMED",
            redeemedAt: now.toISOString(),
            wristbandCount: redeemed.quantity,
          },
        },
        tx
      );
      return { ok: true as const, order: redeemed };
    }

    // Check why atomic update affected 0 rows
    const [existing] = await tx
      .select()
      .from(bookingOrders)
      .where(eq(bookingOrders.id, orderId))
      .limit(1);

    if (!existing) {
      throw new TicketingError("Kode booking tidak ditemukan.", 404, "ORDER_NOT_FOUND");
    }

    if (existing.status === "REDEEMED") {
      let staffName = "Petugas Loket";
      if (existing.redeemedBy) {
        const [staff] = await tx
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, existing.redeemedBy))
          .limit(1);
        if (staff) staffName = staff.fullName;
      }
      throw new TicketingError(
        `Sudah ditukar gelang pada ${existing.redeemedAt ? new Intl.DateTimeFormat("id-ID", { timeStyle: "short", dateStyle: "short", timeZone: "Asia/Jakarta" }).format(existing.redeemedAt) : "-"} oleh ${staffName}.`,
        409,
        "ALREADY_REDEEMED",
        {
          redeemedAt: existing.redeemedAt?.toISOString() ?? null,
          redeemedByName: staffName,
        }
      );
    }

    throw new TicketingError(
      `Tiket belum bisa ditukar gelang karena status saat ini adalah "${formatOrderStatusLabel(existing.status)}".`,
      409,
      "NOT_ELIGIBLE_FOR_REDEEM"
    );
  });
}

/**
 * Collects payment for RESERVED_ONSITE orders at School (H-1) or Loket B (Showday),
 * optionally redeeming wristbands atomically in the same action.
 */
export async function payOnsiteOrderAtLoket(
  orderId: string,
  alsoRedeem: boolean,
  actor: AuditActor
) {
  return withDbTransaction(async (tx) => {
    const lockRes = await tx.execute(
      sql`SELECT id, booking_code, status, quantity, total_idr, entitlement_snapshot
          FROM booking_orders
          WHERE id = ${orderId}::uuid
          FOR UPDATE`
    );
    const row = lockRes.rows[0] as
      | {
          id: string;
          booking_code: string;
          status: string;
          quantity: number;
          total_idr: number;
          entitlement_snapshot: EntitlementSnapshot;
        }
      | undefined;

    if (!row) {
      throw new TicketingError("Pesanan tidak ditemukan.", 404, "ORDER_NOT_FOUND");
    }
    if (row.status !== "RESERVED_ONSITE") {
      throw new TicketingError(
        `Pesanan ini bukan reservasi Bayar di Sekolah (status saat ini: ${formatOrderStatusLabel(row.status)}).`,
        409,
        "INVALID_STATE"
      );
    }

    // Free unpaid onsite cap counter while keeping booked_count locked!
    const sessionIds = [...(row.entitlement_snapshot.session_ids ?? [])].sort();
    for (const sid of sessionIds) {
      await tx
        .update(showSessions)
        .set({
          onsiteReservedCount: sql`GREATEST(0, ${showSessions.onsiteReservedCount} - ${Number(row.quantity)})`,
        })
        .where(eq(showSessions.id, sid));
    }

    const now = new Date();
    const nextStatus = alsoRedeem ? "REDEEMED" : "PAID";
    const [updated] = await tx
      .update(bookingOrders)
      .set({
        status: nextStatus,
        paidAt: now,
        approvedBy: actor.id ?? null,
        redeemedAt: alsoRedeem ? now : null,
        redeemedBy: alsoRedeem ? actor.id ?? null : null,
      })
      .where(eq(bookingOrders.id, orderId))
      .returning();

    await writeAuditLog(
      {
        actor,
        action: alsoRedeem ? "PAY_ONSITE_AND_REDEEM" : "PAY_ONSITE_ONLY",
        entityType: "booking_order",
        entityId: row.id,
        before: { status: "RESERVED_ONSITE", bookingCode: row.booking_code },
        after: {
          status: nextStatus,
          collectedIdr: Number(row.total_idr),
          quantity: Number(row.quantity),
        },
      },
      tx
    );

    return updated;
  });
}

/**
 * H+30 Privacy Retention Purge: deletes private transfer proof files and anonymizes PII
 * while preserving aggregate financial and attendance statistics.
 */
export async function executeH30PiiPurge(actor: AuditActor): Promise<{
  purgedOrdersCount: number;
  deletedProofsCount: number;
}> {
  const db = await getDb();
  const proofs = await db.select().from(paymentProofs);
  let deletedProofsCount = 0;

  for (const proof of proofs) {
    if (proof.privateObjectPath !== "[PURGED_H30]") {
      await deletePrivatePaymentProof(proof.privateObjectPath);
      deletedProofsCount += 1;
    }
  }

  const purgedOrdersCount = await withDbTransaction(async (tx) => {
    await tx
      .update(paymentProofs)
      .set({ privateObjectPath: "[PURGED_H30]" })
      .where(sql`${paymentProofs.privateObjectPath} <> '[PURGED_H30]'`);

    const anonymized = await tx
      .update(bookingOrders)
      .set({
        buyerPhone: "ANONIM-H30",
        buyerEmail: "anonim-h30@purged.local",
      })
      .where(
        and(
          inArray(bookingOrders.status, ["PAID", "REDEEMED", "CANCELLED"]),
          sql`${bookingOrders.buyerPhone} <> 'ANONIM-H30'`
        )
      )
      .returning({ id: bookingOrders.id });

    const [settings] = await tx.select().from(siteSettings).limit(1);
    if (settings) {
      await tx
        .update(siteSettings)
        .set({
          paymentConfig: {
            ...settings.paymentConfig,
            pii_purged_at: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.id, settings.id));
    }

    await writeAuditLog(
      {
        actor,
        action: "PII_PURGE_H30",
        entityType: "site_privacy",
        entityId: "ALL_COMPLETED_ORDERS",
        after: {
          purgedOrdersCount: anonymized.length,
          deletedProofsCount,
          purgedAt: new Date().toISOString(),
        },
      },
      tx
    );

    return anonymized.length;
  });

  return { purgedOrdersCount, deletedProofsCount };
}

/**
 * Matches an incoming QRIS notification amount against active PENDING_PG orders
 * and automatically marks the unique matching order as PAID.
 */
export async function matchAndSettleQrisMutasiByAmount(
  candidateAmounts: number[],
  sourceNote = "Auto-Mutasi Notifikasi QRIS"
): Promise<{
  matched: boolean;
  bookingCode?: string;
  orderId?: string;
  totalIdr?: number;
  reason?: string;
}> {
  const uniqueAmounts = Array.from(
    new Set(candidateAmounts.filter((n) => Number.isInteger(n) && n >= 1000))
  );
  if (uniqueAmounts.length === 0) {
    return { matched: false, reason: "Tidak ada nominal Rupiah yang terbaca dari notifikasi." };
  }

  const db = await getDb();
  const pendingOrders = await db
    .select()
    .from(bookingOrders)
    .where(
      and(
        eq(bookingOrders.status, "PENDING_PG"),
        inArray(bookingOrders.totalIdr, uniqueAmounts)
      )
    )
    .orderBy(desc(bookingOrders.createdAt));

  if (pendingOrders.length === 0) {
    return {
      matched: false,
      reason: `Tidak ditemukan pesanan QRIS aktif dengan nominal ${uniqueAmounts.join(" / ")}.`,
    };
  }

  // Pick the newest non-expired matching pending order (or newest matching order if expiry unset)
  const now = Date.now();
  const target =
    pendingOrders.find((o) => !o.pgExpiresAt || o.pgExpiresAt.getTime() > now) ??
    pendingOrders[0];

  if (!target.pgReference) {
    return { matched: false, reason: "Pesanan tidak memiliki referensi pembayaran." };
  }

  const outcome = await processPaymentWebhookEvent({
    pgReference: target.pgReference,
    eventStatus: "PAID",
    grossAmountIdr: target.totalIdr,
    provider: "QRIS_MUTASI",
  });

  if (outcome.action === "MARKED_PAID" || outcome.action === "ALREADY_PAID") {
    await writeAuditLog({
      actor: { id: null, label: "QRIS_AUTO_MUTASI" },
      action: "QRIS_MUTASI_MATCHED",
      entityType: "booking_order",
      entityId: target.id,
      after: {
        bookingCode: target.bookingCode,
        totalIdr: target.totalIdr,
        sourceNote: sanitizePlainText(sourceNote, 240),
      },
    });
    return {
      matched: true,
      bookingCode: target.bookingCode,
      orderId: target.id,
      totalIdr: target.totalIdr,
    };
  }

  return {
    matched: false,
    bookingCode: target.bookingCode,
    reason: `Status hasil verifikasi: ${outcome.action}`,
  };
}

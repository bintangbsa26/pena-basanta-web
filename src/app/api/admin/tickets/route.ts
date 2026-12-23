import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bookingOrders,
  showSessions,
  shows,
  siteSettings,
  ticketProductSessions,
  ticketProducts,
} from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { sanitizeMultilineText, sanitizePlainText } from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

const createSessionSchema = z.object({
  kind: z.literal("session"),
  showId: z.string().uuid().nullable().optional(),
  sessionName: z.string().trim().min(2).max(160),
  physicalCapacity: z.number().int().min(1).max(100000),
});

const createProductSchema = z.object({
  kind: z.literal("product"),
  name: z.string().trim().min(2).max(160),
  description: z.string().max(400).default(""),
  skuType: z.enum(["ALL_ACCESS", "SINGLE_SHOW", "BUNDLE"]),
  priceIdr: z.number().int().min(0).max(50000000),
  maxPerOrder: z.number().int().min(1).max(5).default(5),
  productQuota: z.number().int().min(1).nullable().optional(),
  isActive: z.boolean().default(true),
  sessionIds: z.array(z.string().uuid()).min(1, "Pilih minimal 1 sesi pertunjukan."),
});

const updateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("session"),
    id: z.string().uuid(),
    sessionName: z.string().trim().min(2).max(160),
    physicalCapacity: z.number().int().min(1).max(100000),
  }),
  z.object({
    kind: z.literal("product"),
    id: z.string().uuid(),
    name: z.string().trim().min(2).max(160),
    description: z.string().max(400).default(""),
    priceIdr: z.number().int().min(0).max(50000000),
    maxPerOrder: z.number().int().min(1).max(5),
    productQuota: z.number().int().min(1).nullable().optional(),
    isActive: z.boolean(),
  }),
  z.object({
    kind: z.literal("payment_config"),
    paymentConfig: z.object({
      pg_auto_enabled: z.boolean(),
      manual_transfer_enabled: z.boolean(),
      pay_at_school_enabled: z.boolean(),
      onsite_cap_percent: z.number().int().min(0).max(100),
      mdr_mode: z.enum(["BUYER_PAYS", "ORGANIZER_PAYS"]),
      mdr_percent: z.number().min(0).max(15),
      mdr_fixed_idr: z.number().int().min(0).max(50000),
      unique_code_enabled: z.boolean(),
      bank_name: z.string().max(120),
      bank_account_number: z.string().max(80),
      bank_account_holder: z.string().max(140),
      pay_at_school_info: z.string().max(600),
      show_barometer: z.boolean(),
    }),
  }),
]);

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();

    const [settingsRows, sessions, products, links, allShows, orderCounts] = await Promise.all([
      db.select().from(siteSettings).limit(1),
      db.select().from(showSessions),
      db.select().from(ticketProducts).orderBy(asc(ticketProducts.createdAt)),
      db.select().from(ticketProductSessions),
      db.select().from(shows).orderBy(asc(shows.sortOrder)),
      db
        .select({
          ticketProductId: bookingOrders.ticketProductId,
          totalOrders: sql<number>`COUNT(*)::int`,
        })
        .from(bookingOrders)
        .groupBy(bookingOrders.ticketProductId),
    ]);

    const orderCountMap = new Map(orderCounts.map((r) => [r.ticketProductId, Number(r.totalOrders)]));

    return NextResponse.json({
      paymentConfig: settingsRows[0]?.paymentConfig ?? null,
      sessions,
      shows: allShows.map((s) => ({ id: s.id, className: s.className, title: s.title, slug: s.slug })),
      products: products.map((p) => ({
        ...p,
        orderCount: orderCountMap.get(p.id) ?? 0,
        sessionIds: links
          .filter((l) => l.ticketProductId === p.id)
          .map((l) => l.showSessionId),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const db = await getDb();

    if (body?.kind === "session") {
      const parsed = createSessionSchema.parse(body);
      const [created] = await db
        .insert(showSessions)
        .values({
          showId: parsed.showId ?? null,
          sessionName: sanitizePlainText(parsed.sessionName, 160),
          physicalCapacity: parsed.physicalCapacity,
          bookedCount: 0,
          onsiteReservedCount: 0,
        })
        .returning();

      await writeAuditLog({
        actor: { id: actor.id, label: actor.fullName },
        action: "CREATE_SESSION",
        entityType: "show_session",
        entityId: created.id,
        after: created,
      });

      return NextResponse.json({ ok: true, session: created }, { status: 201 });
    }

    const parsed = createProductSchema.parse(body);
    const [created] = await db
      .insert(ticketProducts)
      .values({
        name: sanitizePlainText(parsed.name, 160),
        description: sanitizeMultilineText(parsed.description, 400),
        skuType: parsed.skuType,
        priceIdr: parsed.priceIdr,
        maxPerOrder: parsed.maxPerOrder,
        productQuota: parsed.productQuota ?? null,
        soldCount: 0,
        isActive: parsed.isActive,
      })
      .returning();

    await db.insert(ticketProductSessions).values(
      parsed.sessionIds.map((sessionId) => ({
        ticketProductId: created.id,
        showSessionId: sessionId,
      }))
    );

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "CREATE_TICKET_PRODUCT",
      entityType: "ticket_product",
      entityId: created.id,
      after: { ...created, sessionIds: parsed.sessionIds },
    });

    return NextResponse.json({ ok: true, product: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = updateSchema.parse(body);
    const db = await getDb();

    if (parsed.kind === "session") {
      const [existing] = await db
        .select()
        .from(showSessions)
        .where(eq(showSessions.id, parsed.id))
        .limit(1);
      if (!existing) {
        return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
      }
      if (parsed.physicalCapacity < existing.bookedCount) {
        return NextResponse.json(
          {
            error: `Kapasitas fisik (${parsed.physicalCapacity}) tidak boleh lebih kecil dari jumlah kursi yang sudah terpesan (${existing.bookedCount}).`,
          },
          { status: 409 }
        );
      }

      const [updated] = await db
        .update(showSessions)
        .set({
          sessionName: sanitizePlainText(parsed.sessionName, 160),
          physicalCapacity: parsed.physicalCapacity,
        })
        .where(eq(showSessions.id, parsed.id))
        .returning();

      await writeAuditLog({
        actor: { id: actor.id, label: actor.fullName },
        action: "UPDATE_SESSION",
        entityType: "show_session",
        entityId: updated.id,
        before: { physicalCapacity: existing.physicalCapacity, sessionName: existing.sessionName },
        after: { physicalCapacity: updated.physicalCapacity, sessionName: updated.sessionName },
      });

      return NextResponse.json({ ok: true, session: updated });
    }

    if (parsed.kind === "product") {
      const [existing] = await db
        .select()
        .from(ticketProducts)
        .where(eq(ticketProducts.id, parsed.id))
        .limit(1);
      if (!existing) {
        return NextResponse.json({ error: "Produk tiket tidak ditemukan." }, { status: 404 });
      }
      if (
        parsed.productQuota !== null &&
        parsed.productQuota !== undefined &&
        parsed.productQuota < existing.soldCount
      ) {
        return NextResponse.json(
          {
            error: `Kuota produk (${parsed.productQuota}) tidak boleh di bawah jumlah tiket yang sudah terpesan (${existing.soldCount}).`,
          },
          { status: 409 }
        );
      }

      const [updated] = await db
        .update(ticketProducts)
        .set({
          name: sanitizePlainText(parsed.name, 160),
          description: sanitizeMultilineText(parsed.description, 400),
          priceIdr: parsed.priceIdr,
          maxPerOrder: parsed.maxPerOrder,
          productQuota: parsed.productQuota ?? null,
          isActive: parsed.isActive,
        })
        .where(eq(ticketProducts.id, parsed.id))
        .returning();

      await writeAuditLog({
        actor: { id: actor.id, label: actor.fullName },
        action: "UPDATE_TICKET_PRODUCT",
        entityType: "ticket_product",
        entityId: updated.id,
        before: { priceIdr: existing.priceIdr, isActive: existing.isActive, productQuota: existing.productQuota },
        after: { priceIdr: updated.priceIdr, isActive: updated.isActive, productQuota: updated.productQuota },
      });

      return NextResponse.json({ ok: true, product: updated });
    }

    // payment_config update
    const [settings] = await db.select().from(siteSettings).limit(1);
    if (!settings) {
      return NextResponse.json({ error: "Pengaturan situs tidak ditemukan." }, { status: 404 });
    }
    const cfg = parsed.paymentConfig;
    const nextConfig = {
      ...settings.paymentConfig,
      pg_auto_enabled: cfg.pg_auto_enabled,
      manual_transfer_enabled: cfg.manual_transfer_enabled,
      pay_at_school_enabled: cfg.pay_at_school_enabled,
      onsite_cap_percent: cfg.onsite_cap_percent,
      mdr_mode: cfg.mdr_mode,
      mdr_percent: cfg.mdr_percent,
      mdr_fixed_idr: cfg.mdr_fixed_idr,
      unique_code_enabled: cfg.unique_code_enabled,
      bank_name: sanitizePlainText(cfg.bank_name, 120),
      bank_account_number: sanitizePlainText(cfg.bank_account_number, 80),
      bank_account_holder: sanitizePlainText(cfg.bank_account_holder, 140),
      pay_at_school_info: sanitizeMultilineText(cfg.pay_at_school_info, 600),
      show_barometer: cfg.show_barometer,
    };

    const [updatedSettings] = await db
      .update(siteSettings)
      .set({ paymentConfig: nextConfig, updatedAt: new Date() })
      .where(eq(siteSettings.id, settings.id))
      .returning();

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "UPDATE_PAYMENT_CONFIG",
      entityType: "site_settings",
      entityId: settings.id,
      before: settings.paymentConfig,
      after: nextConfig,
    });

    return NextResponse.json({ ok: true, paymentConfig: updatedSettings.paymentConfig });
  } catch (err) {
    return handleApiError(err);
  }
}

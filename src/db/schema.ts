import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import type {
  ArchiveMedia,
  BuyerCategory,
  CastCrewMember,
  EntitlementSnapshot,
  EventMeta,
  EventPhase,
  OrderStatus,
  PaymentConfig,
  PaymentMethod,
  ProofReviewStatus,
  RegionThemeKey,
  SectionContent,
  ShowPublishState,
  SkuType,
  ThemeMode,
  ThemeTokens,
  UserRole,
} from "@/types/domain";

export const siteSettings = pgTable("site_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventPhase: text("event_phase").$type<EventPhase>().notNull().default("SALES"),
  themeMode: text("theme_mode").$type<ThemeMode>().notNull().default("USER_TOGGLE"),
  themeTokens: jsonb("theme_tokens").$type<ThemeTokens>().notNull(),
  paymentConfig: jsonb("payment_config").$type<PaymentConfig>().notNull(),
  eventMeta: jsonb("event_meta").$type<EventMeta>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pageSections = pgTable("page_sections", {
  id: uuid("id").defaultRandom().primaryKey(),
  sectionKey: text("section_key").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  isVisible: boolean("is_visible").notNull().default(true),
  contentDraft: jsonb("content_draft").$type<SectionContent>().notNull(),
  contentPublished: jsonb("content_published").$type<SectionContent>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shows = pgTable("shows", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  className: text("class_name").notNull(),
  title: text("title").notNull(),
  tagline: text("tagline").notNull(),
  synopsisShort: text("synopsis_short").notNull(),
  synopsisFull: text("synopsis_full").notNull(),
  posterUrl: text("poster_url").notNull(),
  trailerUrl: text("trailer_url").notNull().default(""),
  scheduleLabel: text("schedule_label").notNull().default("[REAL DATA - Jadwal tampil diatur di Admin]"),
  durationLabel: text("duration_label").notNull().default("[REAL DATA - Estimasi durasi]"),
  ageGuidance: text("age_guidance").notNull().default("Semua Umur"),
  castAndCrew: jsonb("cast_and_crew").$type<CastCrewMember[]>().notNull(),
  regionThemeKey: text("region_theme_key").$type<RegionThemeKey>().notNull().default("soga"),
  publishState: text("publish_state").$type<ShowPublishState>().notNull().default("PUBLISHED"),
  sortOrder: integer("sort_order").notNull().default(0),
  archiveMedia: jsonb("archive_media").$type<ArchiveMedia>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const showSessions = pgTable("show_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  showId: uuid("show_id").references(() => shows.id, { onDelete: "set null" }),
  sessionName: text("session_name").notNull(),
  startAt: timestamp("start_at", { withTimezone: true }),
  physicalCapacity: integer("physical_capacity").notNull(),
  bookedCount: integer("booked_count").notNull().default(0),
  onsiteReservedCount: integer("onsite_reserved_count").notNull().default(0),
});

export const ticketProducts = pgTable("ticket_products", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  skuType: text("sku_type").$type<SkuType>().notNull().default("ALL_ACCESS"),
  priceIdr: integer("price_idr").notNull(),
  maxPerOrder: integer("max_per_order").notNull().default(5),
  productQuota: integer("product_quota"),
  soldCount: integer("sold_count").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  salesStartAt: timestamp("sales_start_at", { withTimezone: true }),
  salesEndAt: timestamp("sales_end_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const ticketProductSessions = pgTable(
  "ticket_product_sessions",
  {
    ticketProductId: uuid("ticket_product_id")
      .notNull()
      .references(() => ticketProducts.id, { onDelete: "cascade" }),
    showSessionId: uuid("show_session_id")
      .notNull()
      .references(() => showSessions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ticketProductId, t.showSessionId] })]
);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").$type<UserRole>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authSessions = pgTable("auth_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bookingOrders = pgTable("booking_orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  bookingCode: text("booking_code").notNull().unique(),
  accessToken: text("access_token").notNull().unique(),
  ticketProductId: uuid("ticket_product_id")
    .notNull()
    .references(() => ticketProducts.id),
  supportedShowId: uuid("supported_show_id").references(() => shows.id, {
    onDelete: "set null",
  }),
  entitlementSnapshot: jsonb("entitlement_snapshot").$type<EntitlementSnapshot>().notNull(),
  buyerName: text("buyer_name").notNull(),
  buyerPhone: text("buyer_phone").notNull(),
  buyerEmail: text("buyer_email").notNull(),
  buyerCategory: text("buyer_category").$type<BuyerCategory>().notNull(),
  quantity: integer("quantity").notNull(),
  subtotalIdr: integer("subtotal_idr").notNull(),
  feeIdr: integer("fee_idr").notNull().default(0),
  uniqueCodeIdr: integer("unique_code_idr").notNull().default(0),
  totalIdr: integer("total_idr").notNull(),
  paymentMethod: text("payment_method").$type<PaymentMethod>().notNull(),
  status: text("status").$type<OrderStatus>().notNull(),
  pgReference: text("pg_reference").unique(),
  pgPaymentUrl: text("pg_payment_url"),
  pgExpiresAt: timestamp("pg_expires_at", { withTimezone: true }),
  cancellationReason: text("cancellation_reason"),
  emailDeliveryStatus: text("email_delivery_status").notNull().default("PENDING"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  canceledBy: uuid("canceled_by").references(() => users.id, { onDelete: "set null" }),
  redeemedBy: uuid("redeemed_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentProofs = pgTable("payment_proofs", {
  id: uuid("id").defaultRandom().primaryKey(),
  bookingOrderId: uuid("booking_order_id")
    .notNull()
    .references(() => bookingOrders.id, { onDelete: "cascade" }),
  privateObjectPath: text("private_object_path").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  fileSha256: text("file_sha256").notNull(),
  reviewStatus: text("review_status").$type<ProofReviewStatus>().notNull().default("PENDING"),
  reviewNote: text("review_note"),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  actorLabel: text("actor_label").notNull().default("SYSTEM"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  metadataBefore: jsonb("metadata_before"),
  metadataAfter: jsonb("metadata_after"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teaserSubscribers = pgTable("teaser_subscribers", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailLogs = pgTable("email_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  bookingOrderId: uuid("booking_order_id").references(() => bookingOrders.id, {
    onDelete: "set null",
  }),
  recipientEmail: text("recipient_email").notNull(),
  subject: text("subject").notNull(),
  provider: text("provider").notNull(),
  status: text("status").notNull(),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

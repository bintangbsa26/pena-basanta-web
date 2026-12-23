import { NextResponse } from "next/server";
import { asc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOrders } from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { escapeCsvCell } from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireRole(["SUPER_ADMIN"]);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "loket").toLowerCase();
    const range = (url.searchParams.get("range") ?? "ALL").toUpperCase();

    const db = await getDb();

    if (type === "finance") {
      const orders = await db
        .select()
        .from(bookingOrders)
        .orderBy(asc(bookingOrders.createdAt));

      const headers = [
        "Kode Booking",
        "Tanggal Pesan",
        "Nama Pemesan",
        "Kategori",
        "Produk Tiket",
        "Jumlah Tiket",
        "Subtotal IDR",
        "Biaya Layanan IDR",
        "Kode Unik IDR",
        "Total IDR",
        "Metode Pembayaran",
        "Status",
        "Waktu Lunas",
        "Waktu Tukar Gelang",
      ];

      const lines = [headers.map(escapeCsvCell).join(",")];
      for (const o of orders) {
        lines.push(
          [
            o.bookingCode,
            o.createdAt.toISOString(),
            o.buyerName,
            o.buyerCategory,
            o.entitlementSnapshot.product_name,
            o.quantity,
            o.subtotalIdr,
            o.feeIdr,
            o.uniqueCodeIdr,
            o.totalIdr,
            o.paymentMethod,
            o.status,
            o.paidAt ? o.paidAt.toISOString() : "",
            o.redeemedAt ? o.redeemedAt.toISOString() : "",
          ]
            .map(escapeCsvCell)
            .join(",")
        );
      }

      await writeAuditLog({
        actor: { id: actor.id, label: actor.fullName },
        action: "EXPORT_FINANCE_CSV",
        entityType: "export",
        entityId: "finance",
        after: { rowCount: orders.length },
      });

      return new NextResponse("\uFEFF" + lines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="pena-basanta-keuangan-${new Date().toISOString().slice(0, 10)}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Loket offline fallback CSV (only actionable tickets: PAID, RESERVED_ONSITE, REDEEMED)
    const eligible = await db
      .select()
      .from(bookingOrders)
      .where(inArray(bookingOrders.status, ["PAID", "RESERVED_ONSITE", "REDEEMED"]))
      .orderBy(asc(bookingOrders.buyerName));

    const filtered = eligible.filter((o) => {
      const firstChar = (o.buyerName.trim()[0] ?? "A").toUpperCase();
      if (range === "A-M") return firstChar >= "A" && firstChar <= "M";
      if (range === "N-Z") return firstChar < "A" || firstChar > "M";
      return true;
    });

    const headers = [
      "Nama Pemesan",
      "Kode Booking",
      "Jumlah Gelang",
      "Status",
      "Metode Bayar",
      "Tagihan Belum Lunas IDR",
      "Sesi Tercakup",
      "Catatan Tukar Gelang Offline",
    ];

    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const o of filtered) {
      lines.push(
        [
          o.buyerName,
          o.bookingCode,
          o.quantity,
          o.status,
          o.paymentMethod,
          o.status === "RESERVED_ONSITE" ? o.totalIdr : 0,
          o.entitlementSnapshot.session_names.join(" | "),
          o.status === "REDEEMED" ? `SUDAH DITUKAR (${o.redeemedAt?.toISOString() ?? ""})` : "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "EXPORT_LOKET_CSV",
      entityType: "export",
      entityId: `loket-${range}`,
      after: { range, rowCount: filtered.length },
    });

    const fileRangeSlug = range.toLowerCase().replace(/[^a-z0-9-]/g, "");
    return new NextResponse("\uFEFF" + lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="pena-basanta-loket-${fileRangeSlug}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

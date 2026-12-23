"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriGlyph, CheckSealGlyph, DownloadGlyph } from "@/components/icons/StageIcons";
import {
  formatDateTimeId,
  formatIdr,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from "@/lib/format";
import type { OrderStatus } from "@/types/domain";

interface OrderProof {
  id: string;
  reviewStatus: string;
  reviewNote: string | null;
  uploadedAt: string;
  fileSizeBytes: number;
  isPurged: boolean;
  isDuplicateReceipt: boolean;
  signedUrl: string | null;
}

interface AdminOrder {
  id: string;
  bookingCode: string;
  accessToken: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerCategory: string;
  quantity: number;
  totalIdr: number;
  uniqueCodeIdr: number;
  paymentMethod: string;
  status: OrderStatus;
  emailDeliveryStatus: string;
  cancellationReason: string | null;
  createdAt: string;
  paidAt: string | null;
  redeemedAt: string | null;
  entitlementSnapshot: {
    product_name: string;
    session_names: string[];
  };
  supportedShow: { className: string; title: string } | null;
  proofs: OrderProof[];
}

function AdminOrdersInner() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "ALL";

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Proof inspection modal
  const [inspectOrder, setInspectOrder] = useState<AdminOrder | null>(null);
  const [actionNote, setActionNote] = useState("");

  // Permanent delete modal (supports PAID, REDEEMED, and all statuses)
  const [deleteTarget, setDeleteTarget] = useState<AdminOrder | null>(null);
  const [deleteReason, setDeleteReason] = useState("Pesanan uji/salah input dihapus agar tidak masuk perhitungan");

  // Bulk Cancel & Restock form
  const [bulkStatus, setBulkStatus] = useState<"RESERVED_ONSITE" | "PENDING_MANUAL" | "PENDING_PG">("RESERVED_ONSITE");
  const [bulkBeforeDate, setBulkBeforeDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [bulkReason, setBulkReason] = useState("Pesanan belum dilunasi hingga batas penagihan panitia");
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (methodFilter !== "ALL") qs.set("method", methodFilter);
      if (query.trim()) qs.set("q", query.trim());

      const res = await fetch(`/api/admin/orders?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat daftar pesanan.");
      } else {
        setOrders(data.orders ?? []);
      }
    } catch {
      setError("Koneksi ke server terputus.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, methodFilter, query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function callOrderAction(
    orderId: string,
    endpoint: string,
    body?: Record<string, unknown>
  ) {
    setBusyId(orderId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : "{}",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Aksi gagal dijalankan.");
      } else {
        setNotice(data.message ?? "Aksi berhasil.");
        setInspectOrder(null);
        setDeleteTarget(null);
        setActionNote("");
        await load();
      }
    } catch {
      setError("Koneksi terganggu saat memproses aksi pesanan.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkCancel(e: React.FormEvent) {
    e.preventDefault();
    setBulkBusy(true);
    setError(null);
    setNotice(null);
    try {
      const iso = new Date(bulkBeforeDate).toISOString();
      const res = await fetch("/api/admin/orders/bulk-cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: bulkStatus,
          createdBeforeIso: iso,
          reason: bulkReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menjalankan Cancel & Restock massal.");
      } else {
        setNotice(data.message);
        await load();
      }
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setBulkBusy(false);
    }
  }

  function buildWhatsAppHelpLink(order: AdminOrder): string {
    const appOrigin = typeof window !== "undefined" ? window.location.origin : "";
    const ticketUrl = `${appOrigin}/tiket/${order.accessToken}`;
    const message = [
      `Halo ${order.buyerName}, ini panitia Pena Basanta.`,
      `Berikut info pesanan tiket Anda:`,
      `Kode Booking: ${order.bookingCode}`,
      `Status: ${formatOrderStatusLabel(order.status)}`,
      `Jumlah: ${order.quantity} tiket (${formatIdr(order.totalIdr)})`,
      `Tautan E-Ticket: ${ticketUrl}`,
    ].join("\n");
    const digits = order.buyerPhone.replace(/\D/g, "");
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <div>
          <h1 className="font-display text-3xl font-bold">Pesanan, Verifikasi Transfer &amp; Restock</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
            Verifikasi bukti transfer manual via tautan privat 5 menit, tangani pembayaran terlambat, lakukan Cancel &amp; Restock atomik, dan unduh cadangan CSV Loket.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/admin/export/loket-csv?range=A-M" className="pb-btn-secondary text-xs no-underline">
            <DownloadGlyph className="h-4 w-4" />
            <span>CSV Loket A-M</span>
          </a>
          <a href="/api/admin/export/loket-csv?range=N-Z" className="pb-btn-secondary text-xs no-underline">
            <DownloadGlyph className="h-4 w-4" />
            <span>CSV Loket N-Z</span>
          </a>
          <a href="/api/admin/export/loket-csv?type=finance" className="pb-btn-secondary text-xs no-underline">
            <DownloadGlyph className="h-4 w-4" />
            <span>CSV Keuangan</span>
          </a>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}>
          <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-success-bg)", borderColor: "var(--pb-success)", color: "var(--pb-success)" }}>
          <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="grid gap-3 rounded border p-4 sm:grid-cols-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <input
          aria-label="Cari kode booking, nama, WA, atau email"
          type="search"
          placeholder="Cari kode booking, nama, WA…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pb-input text-sm sm:col-span-2"
        />
        <select
          aria-label="Filter status pesanan"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="pb-input text-sm"
        >
          <option value="ALL">Semua Status</option>
          <option value="PENDING_MANUAL">Menunggu Verifikasi Transfer</option>
          <option value="RESERVED_ONSITE">Bayar di Sekolah (Belum Lunas)</option>
          <option value="PENDING_PG">Menunggu Pembayaran PG</option>
          <option value="LATE_PAYMENT_NEEDS_REVIEW">Late Payment (Perlu Review)</option>
          <option value="PAID">Lunas (Siap Tukar Gelang)</option>
          <option value="REDEEMED">Sudah Tukar Gelang</option>
          <option value="CANCELLED">Dibatalkan</option>
        </select>
        <select
          aria-label="Filter metode pembayaran"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="pb-input text-sm"
        >
          <option value="ALL">Semua Metode Bayar</option>
          <option value="PG_AUTO">Otomatis (PG)</option>
          <option value="MANUAL_TRANSFER">Transfer Manual</option>
          <option value="PAY_AT_SCHOOL">Bayar di Sekolah</option>
        </select>
      </div>

      {/* Orders List */}
      {loading ? (
        <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat daftar pesanan…</p>
      ) : orders.length === 0 ? (
        <div className="rounded border p-8 text-center" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
          <p className="font-display text-xl font-bold">Belum ada pesanan pada filter ini</p>
          <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
            Ubah filter status atau metode pembayaran untuk melihat transaksi lainnya.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const latestProof = order.proofs[0] ?? null;
            const isBusy = busyId === order.id;

            return (
              <article
                key={order.id}
                className="rounded border p-5"
                style={{
                  backgroundColor: "var(--pb-surface)",
                  borderColor:
                    order.status === "LATE_PAYMENT_NEEDS_REVIEW"
                      ? "var(--pb-danger)"
                      : "var(--pb-border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                        {order.bookingCode}
                      </span>
                      <span className="rounded border px-2 py-0.5 text-xs font-bold" style={{ borderColor: "var(--pb-border)" }}>
                        {formatOrderStatusLabel(order.status)}
                      </span>
                      {latestProof?.isDuplicateReceipt ? (
                        <span
                          className="rounded border px-2 py-0.5 text-xs font-bold"
                          style={{
                            backgroundColor: "var(--pb-danger-bg)",
                            borderColor: "var(--pb-danger)",
                            color: "var(--pb-danger)",
                          }}
                        >
                          PERINGATAN: File Bukti Duplikat (SHA-256 Sama)
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-lg font-bold">
                      {order.buyerName}{" "}
                      <span className="text-xs font-normal" style={{ color: "var(--pb-muted)" }}>
                        ({order.buyerCategory})
                      </span>
                    </p>
                    <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                      WA: {order.buyerPhone} · Email: {order.buyerEmail} · Dipesan {formatDateTimeId(order.createdAt)}
                    </p>
                    <p className="mt-1 text-sm">
                      {order.quantity} tiket · <strong>{formatIdr(order.totalIdr)}</strong> ·{" "}
                      {formatPaymentMethodLabel(order.paymentMethod)}
                      {order.supportedShow ? ` · Dukung ${order.supportedShow.className}` : ""}
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === "PENDING_MANUAL" ? (
                      <>
                        {latestProof?.signedUrl ? (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectOrder(order);
                              setActionNote("");
                            }}
                            className="pb-btn-secondary text-xs"
                          >
                            Lihat Bukti Privat (5 Menit)
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void callOrderAction(order.id, "approve")}
                          className="pb-btn-primary text-xs"
                        >
                          ACC Lunas
                        </button>
                      </>
                    ) : null}

                    {order.status === "LATE_PAYMENT_NEEDS_REVIEW" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void callOrderAction(order.id, "resolve-late", {
                              resolution: "APPROVE_IF_AVAILABLE",
                              note: "Diluluskan oleh Super Admin karena kursi masih tersedia",
                            })
                          }
                          className="pb-btn-primary text-xs"
                        >
                          Luluskan Jika Stok Ada
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void callOrderAction(order.id, "resolve-late", {
                              resolution: "CLOSE_MANUAL_REFUND",
                              note: "Ditutup setelah bendahara melakukan refund manual",
                            })
                          }
                          className="pb-btn-secondary text-xs"
                        >
                          Tutup Kasus (Refund Manual)
                        </button>
                      </>
                    ) : null}

                    {(order.status === "PENDING_MANUAL" ||
                      order.status === "RESERVED_ONSITE" ||
                      order.status === "PENDING_PG") ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void callOrderAction(order.id, "cancel-restock", {
                            reason: "Dibatalkan & restock manual oleh Super Admin",
                          })
                        }
                        className="pb-btn-secondary text-xs"
                        style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                      >
                        Cancel &amp; Restock
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void callOrderAction(order.id, "resend-email")}
                      className="pb-btn-secondary text-xs"
                    >
                      Kirim Ulang Email ({order.emailDeliveryStatus})
                    </button>

                    {order.buyerPhone !== "ANONIM-H30" ? (
                      <a
                        href={buildWhatsAppHelpLink(order)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-btn-secondary text-xs no-underline"
                        title="Gunakan hanya untuk bantuan per kasus, bukan kirim massal"
                      >
                        Kirim via WhatsApp
                      </a>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setDeleteTarget(order);
                        setDeleteReason(
                          order.status === "PAID" || order.status === "REDEEMED"
                            ? "Pesanan lunas dibatalkan/dihapus agar tidak masuk perhitungan omzet dan barometer"
                            : "Pesanan dihapus permanen dari sistem"
                        );
                      }}
                      className="pb-btn-secondary text-xs"
                      style={{
                        borderColor: "var(--pb-danger)",
                        color: "var(--pb-danger)",
                        backgroundColor: "var(--pb-danger-bg)",
                      }}
                    >
                      Hapus Pesanan
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
        Catatan WhatsApp: Tombol <em>Kirim via WhatsApp</em> membuka tautan <code>wa.me</code> untuk membantu pembeli per kasus (misalnya lupa cek email). Jangan gunakan untuk pengiriman massal beruntun agar nomor panitia tidak dibatasi WhatsApp.
      </p>

      {/* Bulk Cancel & Restock Panel */}
      <form
        onSubmit={handleBulkCancel}
        className="rounded border p-6 space-y-4"
        style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}
      >
        <h2 className="font-display text-2xl font-bold">Cancel &amp; Restock Massal (Jalur Belum Lunas)</h2>
        <p className="text-sm" style={{ color: "var(--pb-muted)" }}>
          Karena jalur Bayar di Sekolah tidak memakai auto-hangus, gunakan alat ini untuk melepaskan kembali kursi dari pesanan belum lunas yang dibuat sebelum tanggal tertentu secara atomik.
        </p>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="bulk-status" className="mb-1 block text-xs font-semibold">Status Target</label>
            <select
              id="bulk-status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as typeof bulkStatus)}
              className="pb-input text-sm"
            >
              <option value="RESERVED_ONSITE">Bayar di Sekolah (RESERVED_ONSITE)</option>
              <option value="PENDING_MANUAL">Transfer Manual Belum ACC (PENDING_MANUAL)</option>
              <option value="PENDING_PG">Invoice PG Tertunda (PENDING_PG)</option>
            </select>
          </div>
          <div>
            <label htmlFor="bulk-before" className="mb-1 block text-xs font-semibold">Dipesan Sebelum Tanggal &amp; Jam</label>
            <input
              id="bulk-before"
              type="datetime-local"
              value={bulkBeforeDate}
              onChange={(e) => setBulkBeforeDate(e.target.value)}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="bulk-reason" className="mb-1 block text-xs font-semibold">Alasan Audit</label>
            <input
              id="bulk-reason"
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              className="pb-input text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={bulkBusy}
          className="pb-btn-secondary text-sm"
          style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
        >
          {bulkBusy ? "Memproses cancel & restock massal…" : "Jalankan Cancel & Restock Massal"}
        </button>
      </form>

      {/* Private Signed Proof Inspection Modal */}
      {inspectOrder && inspectOrder.proofs[0]?.signedUrl ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(14, 10, 7, 0.8)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectOrder(null);
          }}
        >
          <div
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-labelledby="proof-modal-title"
            className="pb-modal-scroll max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded border p-6"
            style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border)" }}
          >
            <div className="flex items-start justify-between gap-4 border-b pb-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <div>
                <h2 id="proof-modal-title" className="font-display text-2xl font-bold">
                  Bukti Transfer {inspectOrder.bookingCode}
                </h2>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  {inspectOrder.buyerName} · Nominal seharusnya: <strong>{formatIdr(inspectOrder.totalIdr)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectOrder(null)}
                className="pb-btn-secondary text-xs"
              >
                Tutup
              </button>
            </div>

            {inspectOrder.proofs[0].isDuplicateReceipt ? (
              <div
                role="alert"
                className="mt-4 rounded border p-3 text-xs font-bold"
                style={{
                  backgroundColor: "var(--pb-danger-bg)",
                  borderColor: "var(--pb-danger)",
                  color: "var(--pb-danger)",
                }}
              >
                Peringatan Keamanan: Hash SHA-256 foto bukti ini identik dengan bukti yang pernah diunggah pada pesanan lain. Periksa mutasi rekening bank asli sebelum ACC.
              </div>
            ) : null}

            <div className="mt-4 overflow-hidden rounded border bg-black/5 p-2" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <img
                src={inspectOrder.proofs[0].signedUrl}
                alt={`Bukti transfer ${inspectOrder.bookingCode}`}
                width={720}
                height={960}
                className="mx-auto max-h-[420px] w-auto object-contain"
              />
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="reject-note" className="mb-1 block text-xs font-semibold">
                  Catatan Penolakan (wajib diisi jika meminta pembeli unggah ulang)
                </label>
                <input
                  id="reject-note"
                  placeholder="Contoh: Nominal transfer kurang kode unik atau gambar buram…"
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  className="pb-input text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === inspectOrder.id}
                  onClick={() => void callOrderAction(inspectOrder.id, "approve")}
                  className="pb-btn-primary text-xs"
                >
                  ACC Pembayaran (Lunas)
                </button>
                <button
                  type="button"
                  disabled={busyId === inspectOrder.id || actionNote.trim().length < 5}
                  onClick={() =>
                    void callOrderAction(inspectOrder.id, "reject-proof", { note: actionNote.trim() })
                  }
                  className="pb-btn-secondary text-xs"
                >
                  Tolak &amp; Minta Re-Upload
                </button>
                <button
                  type="button"
                  disabled={busyId === inspectOrder.id}
                  onClick={() =>
                    void callOrderAction(inspectOrder.id, "cancel-restock", {
                      reason: actionNote.trim() || "Bukti transfer tidak sah, dibatalkan dan kuota dikembalikan",
                    })
                  }
                  className="pb-btn-secondary text-xs"
                  style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                >
                  Tolak &amp; Cancel Restock
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Permanent Delete Order Confirmation Modal */}
      {deleteTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(14, 10, 7, 0.78)", backdropFilter: "blur(6px)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-order-modal-title"
            className="pb-glass-panel pb-modal-scroll max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl p-6"
          >
            <div className="flex items-start justify-between gap-4 border-b pb-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <div>
                <h2 id="delete-order-modal-title" className="font-display text-2xl font-bold">
                  Hapus Pesanan {deleteTarget.bookingCode}?
                </h2>
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  {deleteTarget.buyerName} · {deleteTarget.quantity} tiket ·{" "}
                  <strong>{formatIdr(deleteTarget.totalIdr)}</strong> · Status:{" "}
                  {formatOrderStatusLabel(deleteTarget.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="pb-btn-secondary text-xs"
              >
                Batal
              </button>
            </div>

            <div
              role="alert"
              className="mt-4 rounded-lg border p-3.5 text-xs leading-relaxed"
              style={{
                backgroundColor: "var(--pb-danger-bg)",
                borderColor: "var(--pb-danger)",
                color: "var(--pb-danger)",
              }}
            >
              <strong>Dampak Penghapusan Permanen:</strong> Pesanan ini (termasuk jika sudah dibayar / lunas atau sudah tukar gelang) akan dihapus dari database dan <strong>tidak lagi masuk perhitungan</strong> omzet, total tiket terjual, Barometer Antusiasme, rekap Loket, maupun ekspor CSV. Jika pesanan masih menahan kuota kursi, {deleteTarget.quantity} kursi akan otomatis dikembalikan. Riwayat penghapusan tetap tercatat di Audit Log.
            </div>

            <div className="mt-4">
              <label htmlFor="delete-order-reason" className="mb-1 block text-xs font-semibold">
                Alasan Penghapusan (wajib untuk Audit Log)
              </label>
              <input
                id="delete-order-reason"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Contoh: Pesanan uji coba / refund penuh oleh panitia"
                className="pb-input text-sm"
              />
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="pb-btn-secondary text-xs"
              >
                Batalkan
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id || deleteReason.trim().length < 3}
                onClick={() =>
                  void callOrderAction(deleteTarget.id, "delete", {
                    reason: deleteReason.trim(),
                  })
                }
                className="pb-btn-primary text-xs"
                style={{
                  backgroundColor: "var(--pb-danger)",
                  borderColor: "var(--pb-danger)",
                  color: "#FAF6EE",
                }}
              >
                {busyId === deleteTarget.id ? "Menghapus pesanan…" : "Ya, Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<p className="text-sm">Memuat daftar pesanan…</p>}>
      <AdminOrdersInner />
    </Suspense>
  );
}

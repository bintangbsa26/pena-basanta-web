"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  AlertTriGlyph,
  CheckSealGlyph,
  ClockGlyph,
  QrScanGlyph,
  SearchGlyph,
} from "@/components/icons/StageIcons";
import {
  formatDateTimeId,
  formatIdr,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from "@/lib/format";
import type { OrderStatus, UserRole } from "@/types/domain";

interface LoketOrder {
  id: string;
  bookingCode: string;
  buyerName: string;
  buyerCategory: string;
  quantity: number;
  totalIdr: number;
  paymentMethod: string;
  status: OrderStatus;
  entitlementSnapshot: {
    product_name: string;
    session_names: string[];
  };
  paidAt: string | null;
  redeemedAt: string | null;
  redeemedByName: string | null;
  createdAt: string;
}

interface PersonalSummary {
  staffName: string;
  onsiteCollectedOrders: number;
  onsiteCollectedTickets: number;
  onsiteCollectedIdr: number;
  redeemedOrders: number;
  redeemedWristbands: number;
}

export function LoketClient({
  user,
}: {
  user: { id: string; fullName: string; role: UserRole };
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LoketOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<LoketOrder | null>(null);
  const [summary, setSummary] = useState<PersonalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Camera QR shortcut state (permission requested ONLY after explicit user click!)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const runSearch = useCallback(async (qValue: string, autoSelectFirst = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/loket/search?q=${encodeURIComponent(qValue.trim())}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.push("/masuk");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat data loket.");
        return;
      }
      const rows: LoketOrder[] = data.results ?? [];
      setResults(rows);
      setSummary(data.personalSummary ?? null);

      if (autoSelectFirst && rows.length > 0) {
        setSelectedOrder(rows[0]);
      } else {
        setSelectedOrder((prev) => {
          if (!prev) return rows[0] ?? null;
          return rows.find((r) => r.id === prev.id) ?? rows[0] ?? null;
        });
      }
    } catch {
      setError("Koneksi ke server terputus. Jika sinyal gedung mati total, gunakan berkas CSV cadangan loket.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void runSearch("");
  }, [runSearch]);

  const stopScanner = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setScannerOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  async function startQrScanner() {
    setScannerError(null);
    setScannerOpen(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError("Browser ini tidak mendukung akses kamera. Ketik Kode Booking secara manual.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();

        const scanFrame = () => {
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || !streamRef.current) return;

          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded?.data) {
                const scanned = decoded.data.trim().toUpperCase();
                stopScanner();
                setQuery(scanned);
                setFeedback({ kind: "success", text: `QR terbaca: ${scanned}. Cocokkan Nama Pemesan sebelum menyerahkan gelang.` });
                void runSearch(scanned, true);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      }
    } catch {
      setScannerError("Izin kamera ditolak atau kamera tidak tersedia. Gunakan kotak pencarian manual.");
    }
  }

  async function handleRedeem(orderId: string) {
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/loket/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error ?? "Gagal menukar gelang." });
      } else {
        setFeedback({ kind: "success", text: data.message });
      }
      await runSearch(query);
    } catch {
      setFeedback({ kind: "error", text: "Koneksi terputus saat mengonfirmasi tukar gelang." });
    } finally {
      setActionBusy(false);
    }
  }

  async function handlePayOnsite(orderId: string, alsoRedeem: boolean) {
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/loket/pay-and-redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, alsoRedeem }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error ?? "Gagal mencatat pelunasan." });
      } else {
        setFeedback({ kind: "success", text: data.message });
      }
      await runSearch(query);
    } catch {
      setFeedback({ kind: "error", text: "Koneksi terputus saat memproses pelunasan." });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    window.location.assign("/masuk");
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--pb-bg)", color: "var(--pb-text)" }}>
      <div className="pb-batik-spectrum-bar" aria-hidden="true" />
      {/* Lightweight High-Contrast Loket Top Bar */}
      <header
        className="border-b px-4 py-3 sm:px-6"
        style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold sm:text-2xl">
              Panel Loket Hari-H Pena Basanta
            </h1>
            <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
              Petugas aktif: <strong>{user.fullName}</strong> ({user.role === "SUPER_ADMIN" ? "Super Admin" : "Petugas Loket"})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user.role === "SUPER_ADMIN" ? (
              <Link href="/admin" className="pb-btn-secondary text-xs no-underline">
                Ke Panel Admin
              </Link>
            ) : null}
            <button type="button" onClick={handleLogout} className="pb-btn-secondary text-xs">
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Personal Staff Cashier & Wristband Summary */}
        {summary ? (
          <section
            aria-label="Ringkasan kerja petugas"
            className="grid gap-3 rounded border p-4 sm:grid-cols-3"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                Gelang Anda Serahkan
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {summary.redeemedWristbands} gelang ({summary.redeemedOrders} kode)
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                Pelunasan Bayar di Sekolah Anda Terima
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {formatIdr(summary.onsiteCollectedIdr)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                Transaksi Tunai/Loket Pribadi
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {summary.onsiteCollectedOrders} pesanan ({summary.onsiteCollectedTickets} tiket)
              </p>
            </div>
          </section>
        ) : null}

        {/* Instant Search + QR Shortcut */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query, true);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <div className="flex-1">
            <label htmlFor="loket-search" className="sr-only">
              Cari Kode Booking atau Nama Pemesan
            </label>
            <input
              id="loket-search"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Ketik Kode Booking (PB-XXXX-XXXX) atau Nama Pemesan…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                void runSearch(e.target.value);
              }}
              className="pb-input min-h-[52px] text-base font-medium"
            />
          </div>
          <button type="submit" className="pb-btn-primary min-h-[52px] px-6 text-sm">
            <SearchGlyph className="h-5 w-5" />
            <span>Cari</span>
          </button>
          <button
            type="button"
            onClick={() => (scannerOpen ? stopScanner() : void startQrScanner())}
            className="pb-btn-secondary min-h-[52px] px-5 text-sm"
          >
            <QrScanGlyph className="h-5 w-5" />
            <span>{scannerOpen ? "Tutup Kamera" : "Pindai QR"}</span>
          </button>
        </form>

        {/* Camera QR Scanner Panel */}
        {scannerOpen ? (
          <div
            className="rounded border p-4"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">
                Arahkan kamera ke QR E-Ticket untuk mengisi otomatis Kode Booking
              </p>
              <button type="button" onClick={stopScanner} className="pb-btn-secondary text-xs">
                Batalkan
              </button>
            </div>
            {scannerError ? (
              <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--pb-danger)" }}>
                {scannerError}
              </p>
            ) : (
              <div className="mt-3 overflow-hidden rounded border bg-black" style={{ borderColor: "var(--pb-border)" }}>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="mx-auto max-h-72 w-full object-contain"
                />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}
          </div>
        ) : null}

        {feedback ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded border p-4 text-sm font-semibold"
            style={{
              backgroundColor: feedback.kind === "success" ? "var(--pb-success-bg)" : "var(--pb-danger-bg)",
              borderColor: feedback.kind === "success" ? "var(--pb-success)" : "var(--pb-danger)",
              color: feedback.kind === "success" ? "var(--pb-success)" : "var(--pb-danger)",
            }}
          >
            {feedback.kind === "success" ? (
              <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
            ) : (
              <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded border p-4 text-sm font-semibold"
            style={{
              backgroundColor: "var(--pb-danger-bg)",
              borderColor: "var(--pb-danger)",
              color: "var(--pb-danger)",
            }}
          >
            {error}
          </div>
        ) : null}

        {/* Split workspace: Active Verification Card + Matching Results List */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Primary Verification Card */}
          <section className="lg:col-span-7" aria-label="Kartu verifikasi aktif">
            {selectedOrder ? (
              <div
                className="rounded border-2 p-6"
                style={{
                  backgroundColor: "var(--pb-surface)",
                  borderColor:
                    selectedOrder.status === "REDEEMED"
                      ? "var(--pb-danger)"
                      : selectedOrder.status === "PAID"
                        ? "var(--pb-success)"
                        : "var(--pb-border)",
                }}
              >
                {/* Big Red Anti-Double-Redeem Warning */}
                {selectedOrder.status === "REDEEMED" ? (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-3 rounded border-2 p-4"
                    style={{
                      backgroundColor: "var(--pb-danger-bg)",
                      borderColor: "var(--pb-danger)",
                      color: "var(--pb-danger)",
                    }}
                  >
                    <AlertTriGlyph className="mt-0.5 h-7 w-7 shrink-0" />
                    <div>
                      <p className="text-lg font-extrabold">
                        PERINGATAN: GELANG SUDAH PERNAH DITUKAR
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        Sudah ditukar pada {formatDateTimeId(selectedOrder.redeemedAt)} oleh{" "}
                        {selectedOrder.redeemedByName || "Petugas Loket"}. Jangan serahkan gelang ulang.
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
                  <div>
                    <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                      NAMA PEMESAN (COCOKKAN IDENTITAS)
                    </p>
                    <h2 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
                      {selectedOrder.buyerName}
                    </h2>
                    <p className="mt-1 font-mono text-lg font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                      {selectedOrder.bookingCode}
                    </p>
                  </div>

                  {/* Huge Wristband Count Display */}
                  <div
                    className="rounded border-2 px-5 py-3 text-center"
                    style={{
                      backgroundColor: "var(--pb-bg)",
                      borderColor: "var(--pb-cta-bg)",
                    }}
                  >
                    <span className="block font-display text-4xl font-extrabold tabular-nums">
                      {selectedOrder.quantity}
                    </span>
                    <span className="text-xs font-bold">GELANG</span>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Status Pembayaran</dt>
                    <dd className="mt-0.5 font-bold">{formatOrderStatusLabel(selectedOrder.status)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Metode Bayar</dt>
                    <dd className="mt-0.5 font-semibold">{formatPaymentMethodLabel(selectedOrder.paymentMethod)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Produk &amp; Total</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                      {selectedOrder.entitlementSnapshot.product_name} ({formatIdr(selectedOrder.totalIdr)})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>Sesi Tercakup</dt>
                    <dd className="mt-0.5">{selectedOrder.entitlementSnapshot.session_names.join(", ")}</dd>
                  </div>
                </dl>

                {/* Status-Specific High-Touch Action Controls (>=48px) */}
                <div className="mt-6 space-y-3 border-t pt-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
                  {selectedOrder.status === "PAID" ? (
                    <>
                      <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                        Pastikan seluruh rombongan hadir sekaligus. Serahkan tepat {selectedOrder.quantity} gelang lalu tekan tombol konfirmasi.
                      </p>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleRedeem(selectedOrder.id)}
                        className="pb-btn-primary min-h-[56px] w-full text-base"
                      >
                        <CheckSealGlyph className="h-5 w-5" />
                        <span>
                          {actionBusy
                            ? "Mencatat penukaran…"
                            : `Konfirmasi Tukar Gelang (${selectedOrder.quantity} Gelang)`}
                        </span>
                      </button>
                    </>
                  ) : selectedOrder.status === "RESERVED_ONSITE" ? (
                    <div className="space-y-3">
                      <div
                        className="rounded border p-4"
                        style={{
                          backgroundColor: "var(--pb-warning-bg)",
                          borderColor: "var(--pb-warning)",
                          color: "var(--pb-warning)",
                        }}
                      >
                        <p className="text-xs font-bold">TAGIHAN BAYAR DI SEKOLAH / LOKET</p>
                        <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                          {formatIdr(selectedOrder.totalIdr)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handlePayOnsite(selectedOrder.id, true)}
                        className="pb-btn-primary min-h-[54px] w-full text-sm sm:text-base"
                      >
                        {actionBusy
                          ? "Memproses…"
                          : `Terima Pembayaran (${formatIdr(selectedOrder.totalIdr)}) & Tukar ${selectedOrder.quantity} Gelang`}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handlePayOnsite(selectedOrder.id, false)}
                        className="pb-btn-secondary min-h-[48px] w-full text-sm"
                      >
                        Terima Pembayaran Saja (Pelunasan H-1 Sekolah, Gelang Ambil di Hari-H)
                      </button>
                    </div>
                  ) : selectedOrder.status === "REDEEMED" ? null : (
                    <div
                      className="flex items-start gap-2.5 rounded border p-4 text-sm"
                      style={{
                        backgroundColor: "var(--pb-bg)",
                        borderColor: "var(--pb-border)",
                      }}
                    >
                      <ClockGlyph className="mt-0.5 h-5 w-5 shrink-0" />
                      <p>
                        Pesanan ini berstatus <strong>{formatOrderStatusLabel(selectedOrder.status)}</strong> dan belum dapat ditukar gelang. Arahkan pembeli ke petugas loket / Super Admin untuk verifikasi.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                className="rounded border p-8 text-center"
                style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
              >
                <p className="font-display text-xl font-bold">
                  {loading ? "Memuat daftar pesanan…" : "Belum ada pesanan yang cocok"}
                </p>
                <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
                  Ketik Kode Booking atau Nama Pemesan pada kotak pencarian, atau tekan Pindai QR.
                </p>
              </div>
            )}
          </section>

          {/* Search Matches Sidebar */}
          <section className="lg:col-span-5" aria-label="Hasil pencarian pesanan">
            <h2 className="mb-3 text-sm font-bold" style={{ color: "var(--pb-accent)" }}>
              {query.trim() ? `Hasil Pencarian (${results.length})` : `Pesanan Terbaru (${results.length})`}
            </h2>
            {loading && results.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--pb-muted)" }}>
                Memuat data pesanan…
              </p>
            ) : results.length === 0 ? (
              <p className="rounded border p-4 text-sm" style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}>
                Tidak ditemukan kode booking atau nama pemesan dengan kata kunci tersebut.
              </p>
            ) : (
              <div className="space-y-2">
                {results.map((item) => {
                  const isSelected = selectedOrder?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrder(item);
                        setFeedback(null);
                      }}
                      className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded border p-3.5 text-left transition-colors"
                      style={{
                        backgroundColor: isSelected ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor: isSelected ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                      }}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.buyerName}</p>
                        <p className="font-mono text-xs tabular-nums" style={{ color: "var(--pb-accent)" }}>
                          {item.bookingCode} · {item.quantity} gelang
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded border px-2 py-1 text-xs font-bold"
                        style={{
                          borderColor:
                            item.status === "PAID"
                              ? "var(--pb-success)"
                              : item.status === "REDEEMED"
                                ? "var(--pb-danger)"
                                : "var(--pb-warning)",
                          color:
                            item.status === "PAID"
                              ? "var(--pb-success)"
                              : item.status === "REDEEMED"
                                ? "var(--pb-danger)"
                                : "var(--pb-warning)",
                        }}
                      >
                        {item.status === "PAID"
                          ? "LUNAS"
                          : item.status === "REDEEMED"
                            ? "SUDAH TUKAR"
                            : item.status === "RESERVED_ONSITE"
                              ? "BAYAR SEKOLAH"
                              : item.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriGlyph, CheckSealGlyph, DownloadGlyph } from "@/components/icons/StageIcons";
import { formatDateTimeId, formatIdr, formatPhaseLabel } from "@/lib/format";
import type { EventPhase } from "@/types/domain";

interface OverviewData {
  settings: {
    eventPhase: EventPhase;
    eventMeta: { event_name: string };
  } | null;
  metrics: {
    totalCapacity: number;
    totalBooked: number;
    remainingCapacity: number;
    paidOrders: number;
    paidTickets: number;
    paidRevenueIdr: number;
    redeemedTickets: number;
    pendingManualOrders: number;
    reservedOnsiteOrders: number;
    reservedOnsiteTickets: number;
    latePaymentOrders: number;
    teaserSubscribersCount: number;
  };
  sessions: Array<{
    id: string;
    sessionName: string;
    physicalCapacity: number;
    bookedCount: number;
    onsiteReservedCount: number;
  }>;
  recentLogs: Array<{
    id: string;
    actorLabel: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

const PHASES: Array<{ value: EventPhase; title: string; summary: string }> = [
  {
    value: "TEASER",
    title: "Fase 1: Teaser & Coming Soon",
    summary: "Countdown rilis tiket, poster reveal terkunci/terbuka, dan form pengingat email/WA.",
  },
  {
    value: "SALES",
    title: "Fase 2: Penjualan Tiket",
    summary: "Halaman /pesan aktif penuh lintas 3 jalur bayar, barometer dukungan, dan verifikasi transfer.",
  },
  {
    value: "SHOWDAY",
    title: "Fase 3: Hari-H (Showday)",
    summary: "Banner acara hari ini, info pengambilan tiket di loket naik ke atas halaman, 5 poster jadi Digital Playbill.",
  },
  {
    value: "ARCHIVE",
    title: "Fase 4: Arsip Digital",
    summary: "Penjualan tiket ditutup, menu Pesan Tiket disembunyikan, galeri dokumentasi & statistik nyata tampil.",
  },
];

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [switchingPhase, setSwitchingPhase] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal memuat ringkasan Admin.");
      } else {
        setData(json);
      }
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function switchPhase(nextPhase: EventPhase) {
    if (data?.settings?.eventPhase === nextPhase) return;
    setSwitchingPhase(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/phase", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventPhase: nextPhase }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal mengganti fase acara.");
      } else {
        setNotice(`Fase situs berhasil diganti ke ${formatPhaseLabel(nextPhase)}.`);
        await load();
      }
    } catch {
      setError("Koneksi terganggu saat mengganti fase.");
    } finally {
      setSwitchingPhase(false);
    }
  }

  if (loading && !data) {
    return <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat ringkasan operasional Pena Basanta…</p>;
  }

  if (error && !data) {
    return (
      <div role="alert" className="rounded border p-5" style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}>
        <p className="font-semibold">{error}</p>
        <button type="button" onClick={() => void load()} className="pb-btn-secondary mt-3 text-sm">
          Muat Ulang
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { metrics } = data;
  const activePhase = data.settings?.eventPhase ?? "SALES";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <div>
          <h1 className="font-display text-3xl font-bold">Ringkasan Operasional &amp; 4 Fase</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
            Fase aktif saat ini: <strong style={{ color: "var(--pb-accent)" }}>{formatPhaseLabel(activePhase)}</strong>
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

      {/* Priority Action Alerts */}
      {metrics.latePaymentOrders > 0 || metrics.pendingManualOrders > 0 ? (
        <div className="space-y-3">
          {metrics.latePaymentOrders > 0 ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"
              style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
            >
              <div className="flex items-center gap-2.5 text-sm font-bold">
                <AlertTriGlyph className="h-5 w-5 shrink-0" />
                <span>
                  {metrics.latePaymentOrders} transaksi pembayaran terlambat (LATE_PAYMENT_NEEDS_REVIEW) menunggu keputusan panitia.
                </span>
              </div>
              <Link href="/admin/orders?status=LATE_PAYMENT_NEEDS_REVIEW" className="pb-btn-secondary text-xs no-underline">
                Tinjau Sekarang
              </Link>
            </div>
          ) : null}

          {metrics.pendingManualOrders > 0 ? (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"
              style={{ backgroundColor: "var(--pb-warning-bg)", borderColor: "var(--pb-warning)", color: "var(--pb-warning)" }}
            >
              <span className="text-sm font-bold">
                {metrics.pendingManualOrders} pesanan transfer manual menunggu verifikasi bukti transfer.
              </span>
              <Link href="/admin/orders?status=PENDING_MANUAL" className="pb-btn-secondary text-xs no-underline">
                Buka Antrean ACC
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-center gap-2 rounded border p-3.5 text-sm font-semibold" style={{ backgroundColor: "var(--pb-success-bg)", borderColor: "var(--pb-success)", color: "var(--pb-success)" }}>
          <CheckSealGlyph className="h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-semibold" style={{ color: "var(--pb-danger)" }}>
          {error}
        </p>
      ) : null}

      {/* Real Database Metrics Ledger (never fabricated, R-17) */}
      <section aria-label="Angka riil dari database">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded border p-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
            <dt className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>Pemasukan Lunas (Real DB)</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{formatIdr(metrics.paidRevenueIdr)}</dd>
            <dd className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>{metrics.paidTickets} tiket dari {metrics.paidOrders} pesanan</dd>
          </div>
          <div className="rounded border p-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
            <dt className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>Kapasitas Terpesan / Total</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">
              {metrics.totalBooked} / {metrics.totalCapacity}
            </dd>
            <dd className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>Sisa tersedia: {metrics.remainingCapacity} kursi</dd>
          </div>
          <div className="rounded border p-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
            <dt className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>Bayar di Sekolah (Belum Lunas)</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{metrics.reservedOnsiteTickets} tiket</dd>
            <dd className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>{metrics.reservedOnsiteOrders} kode booking aktif</dd>
          </div>
          <div className="rounded border p-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
            <dt className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>Tukar Gelang &amp; Pengingat</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{metrics.redeemedTickets} hadir</dd>
            <dd className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>{metrics.teaserSubscribersCount} pendaftar pengingat Fase 1</dd>
          </div>
        </dl>
      </section>

      {/* 4-Phase Event Switch */}
      <section aria-labelledby="phase-switch-heading" className="rounded border p-6" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}>
        <h2 id="phase-switch-heading" className="font-display text-2xl font-bold">
          Saklar 4 Fase Siklus Acara
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
          Ubah fase untuk menyesuaikan otomatis navigasi, isi hero, perilaku halaman /pesan, dan tampilan poster 5 kelas.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {PHASES.map((phase) => {
            const isCurrent = activePhase === phase.value;
            return (
              <button
                key={phase.value}
                type="button"
                disabled={switchingPhase || isCurrent}
                onClick={() => void switchPhase(phase.value)}
                className="flex flex-col items-start rounded border-2 p-4 text-left transition-colors"
                style={{
                  backgroundColor: isCurrent ? "var(--pb-bg)" : "transparent",
                  borderColor: isCurrent ? "var(--pb-cta-bg)" : "var(--pb-border-subtle)",
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--pb-text)" }}>
                    {phase.title}
                  </span>
                  {isCurrent ? (
                    <span className="rounded px-2 py-0.5 text-xs font-bold" style={{ backgroundColor: "var(--pb-cta-bg)", color: "var(--pb-cta-text)" }}>
                      Aktif
                    </span>
                  ) : null}
                </div>
                <span className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                  {phase.summary}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Audit Log Activity */}
      <section aria-labelledby="recent-audit-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="recent-audit-heading" className="font-display text-2xl font-bold">
            Riwayat Audit Terbaru
          </h2>
          <Link href="/admin/security" className="text-sm font-semibold underline underline-offset-4" style={{ color: "var(--pb-accent)" }}>
            Lihat semua audit log
          </Link>
        </div>
        {data.recentLogs.length === 0 ? (
          <p className="rounded border p-4 text-sm" style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}>
            Belum ada catatan aksi pada audit log. Aksi login, ubah fase, ACC transfer, cancel/restock, dan tukar gelang akan tercatat otomatis di sini.
          </p>
        ) : (
          <div className="overflow-x-auto rounded border" style={{ borderColor: "var(--pb-border-subtle)" }}>
            <table className="w-full text-left text-sm">
              <thead style={{ backgroundColor: "var(--pb-surface)" }}>
                <tr>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Pelaku</th>
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                  <th className="px-4 py-3 font-semibold">Entitas</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--pb-border-subtle)" }}>
                {data.recentLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs tabular-nums" style={{ color: "var(--pb-muted)" }}>
                      {formatDateTimeId(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{log.actorLabel}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{log.action}</td>
                    <td className="px-4 py-2.5 text-xs" style={{ color: "var(--pb-muted)" }}>
                      {log.entityType} ({log.entityId.slice(0, 12)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

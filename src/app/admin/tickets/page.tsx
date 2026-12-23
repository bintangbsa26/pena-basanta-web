"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriGlyph, CheckSealGlyph } from "@/components/icons/StageIcons";
import { formatIdr } from "@/lib/format";
import type { MdrMode, PaymentConfig, SkuType } from "@/types/domain";

interface SessionItem {
  id: string;
  showId: string | null;
  sessionName: string;
  physicalCapacity: number;
  bookedCount: number;
  onsiteReservedCount: number;
}

interface ProductItem {
  id: string;
  name: string;
  description: string;
  skuType: SkuType;
  priceIdr: number;
  maxPerOrder: number;
  productQuota: number | null;
  soldCount: number;
  isActive: boolean;
  orderCount: number;
  sessionIds: string[];
}

interface ShowOption {
  id: string;
  className: string;
  title: string;
}

export default function AdminTicketsPage() {
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [shows, setShows] = useState<ShowOption[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // New session form
  const [newSessName, setNewSessName] = useState("");
  const [newSessCap, setNewSessCap] = useState(150);
  const [newSessShowId, setNewSessShowId] = useState("");

  // New product form
  const [newProdName, setNewProdName] = useState("");
  const [newProdDesc, setNewProdDesc] = useState("");
  const [newProdSku, setNewProdSku] = useState<SkuType>("ALL_ACCESS");
  const [newProdPrice, setNewProdPrice] = useState(35000);
  const [newProdQuota, setNewProdQuota] = useState<string>("");
  const [newProdSessions, setNewProdSessions] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/tickets", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat data tiket.");
        return;
      }
      setSessions(data.sessions ?? []);
      setProducts(data.products ?? []);
      setShows(data.shows ?? []);
      setPaymentConfig(data.paymentConfig ?? null);
      if ((data.sessions ?? []).length > 0 && newProdSessions.length === 0) {
        setNewProdSessions([data.sessions[0].id]);
      }
    } catch {
      setError("Koneksi ke server terganggu.");
    } finally {
      setLoading(false);
    }
  }, [newProdSessions.length]);

  useEffect(() => {
    void load();
  }, [load]);

  async function savePaymentConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentConfig) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tickets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "payment_config", paymentConfig }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Gagal menyimpan pengaturan pembayaran.");
      else setNotice("Pengaturan 3 jalur bayar, cap kuota Bayar di Sekolah, dan MDR berhasil disimpan.");
    } catch {
      setError("Koneksi terputus.");
    } finally {
      setBusy(false);
    }
  }

  async function updateSessionCapacity(sess: SessionItem, nextCap: number) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tickets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "session",
          id: sess.id,
          sessionName: sess.sessionName,
          physicalCapacity: nextCap,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Gagal memperbarui kapasitas sesi.");
      else {
        setNotice(`Kapasitas "${sess.sessionName}" diperbarui menjadi ${nextCap} kursi.`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function createSession(e: React.FormEvent) {
    e.preventDefault();
    if (!newSessName.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "session",
          sessionName: newSessName.trim(),
          physicalCapacity: Number(newSessCap),
          showId: newSessShowId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Gagal membuat sesi baru.");
      else {
        setNotice("Sesi pertunjukan baru berhasil dibuat.");
        setNewSessName("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function createProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!newProdName.trim() || newProdSessions.length === 0) {
      setError("Isi nama produk tiket dan pilih minimal 1 sesi pertunjukan.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product",
          name: newProdName.trim(),
          description: newProdDesc.trim(),
          skuType: newProdSku,
          priceIdr: Number(newProdPrice),
          maxPerOrder: 5,
          productQuota: newProdQuota.trim() ? Number(newProdQuota) : null,
          isActive: true,
          sessionIds: newProdSessions,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Gagal membuat produk tiket.");
      else {
        setNotice("Produk tiket baru berhasil ditambahkan.");
        setNewProdName("");
        setNewProdDesc("");
        setNewProdQuota("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleProductActive(prod: ProductItem) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tickets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "product",
          id: prod.id,
          name: prod.name,
          description: prod.description,
          priceIdr: prod.priceIdr,
          maxPerOrder: prod.maxPerOrder,
          productQuota: prod.productQuota,
          isActive: !prod.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Gagal mengubah status produk.");
      else {
        setNotice(`Produk "${prod.name}" kini ${!prod.isActive ? "Aktif" : "Nonaktif"}.`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading || !paymentConfig) {
    return <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat konfigurasi tiket dan pembayaran…</p>;
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b pb-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <h1 className="font-display text-3xl font-bold">Manajemen Tiket, Sesi &amp; Pembayaran</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
          Kapasitas fisik panggung dipisahkan dari kemasan produk tiket agar Anda bebas mengubah skema (All-Access, Per-Kelas, Bundling, Multi-Batch) tanpa merusak tiket yang sudah terbit.
        </p>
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

      {/* 1. Payment Config (3 Channels, Onsite Cap %, MDR, Rekening) */}
      <form onSubmit={savePaymentConfig} className="rounded border p-6 space-y-5" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">1. Pengaturan 3 Jalur Pembayaran &amp; Cap Kuota</h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center gap-2.5 rounded border p-3 text-sm font-semibold" style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-bg)" }}>
            <input
              type="checkbox"
              checked={paymentConfig.pg_auto_enabled}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, pg_auto_enabled: e.target.checked })}
              className="h-5 w-5"
            />
            <span>Otomatis (QRIS / VA PG)</span>
          </label>
          <label className="flex items-center gap-2.5 rounded border p-3 text-sm font-semibold" style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-bg)" }}>
            <input
              type="checkbox"
              checked={paymentConfig.manual_transfer_enabled}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, manual_transfer_enabled: e.target.checked })}
              className="h-5 w-5"
            />
            <span>Transfer Bank Manual</span>
          </label>
          <label className="flex items-center gap-2.5 rounded border p-3 text-sm font-semibold" style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-bg)" }}>
            <input
              type="checkbox"
              checked={paymentConfig.pay_at_school_enabled}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, pay_at_school_enabled: e.target.checked })}
              className="h-5 w-5"
            />
            <span>Bayar di Sekolah</span>
          </label>
          <label className="flex items-center gap-2.5 rounded border p-3 text-sm font-semibold" style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-bg)" }}>
            <input
              type="checkbox"
              checked={paymentConfig.show_barometer}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, show_barometer: e.target.checked })}
              className="h-5 w-5"
            />
            <span>Tampilkan Barometer Publik</span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cfg-cap" className="mb-1 block text-xs font-semibold">
              Cap Kuota Bayar di Sekolah (% dari kapasitas)
            </label>
            <input
              id="cfg-cap"
              type="number"
              min={0}
              max={100}
              value={paymentConfig.onsite_cap_percent}
              onChange={(e) =>
                setPaymentConfig({ ...paymentConfig, onsite_cap_percent: Number(e.target.value) })
              }
              className="pb-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cfg-mdr-mode" className="mb-1 block text-xs font-semibold">Pembebanan Biaya MDR PG</label>
            <select
              id="cfg-mdr-mode"
              value={paymentConfig.mdr_mode}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, mdr_mode: e.target.value as MdrMode })}
              className="pb-input text-sm"
            >
              <option value="BUYER_PAYS">Dibebankan ke Pembeli (Transparan)</option>
              <option value="ORGANIZER_PAYS">Ditanggung Panitia</option>
            </select>
          </div>
          <div>
            <label htmlFor="cfg-mdr-pct" className="mb-1 block text-xs font-semibold">Tarif MDR (%)</label>
            <input
              id="cfg-mdr-pct"
              type="number"
              step="0.1"
              min={0}
              max={15}
              value={paymentConfig.mdr_percent}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, mdr_percent: Number(e.target.value) })}
              className="pb-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cfg-mdr-fix" className="mb-1 block text-xs font-semibold">Biaya Tetap PG (IDR)</label>
            <input
              id="cfg-mdr-fix"
              type="number"
              min={0}
              value={paymentConfig.mdr_fixed_idr}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, mdr_fixed_idr: Number(e.target.value) })}
              className="pb-input text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="cfg-bank" className="mb-1 block text-xs font-semibold">Nama Bank Transfer Manual</label>
            <input
              id="cfg-bank"
              value={paymentConfig.bank_name}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, bank_name: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="cfg-norek" className="mb-1 block text-xs font-semibold">Nomor Rekening</label>
            <input
              id="cfg-norek"
              value={paymentConfig.bank_account_number}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, bank_account_number: e.target.value })}
              className="pb-input text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cfg-holder" className="mb-1 block text-xs font-semibold">Atas Nama Rekening</label>
            <input
              id="cfg-holder"
              value={paymentConfig.bank_account_holder}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, bank_account_holder: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cfg-onsite-info" className="mb-1 block text-xs font-semibold">
              Instruksi Lokasi &amp; Jam Bayar di Sekolah
            </label>
            <textarea
              id="cfg-onsite-info"
              rows={2}
              value={paymentConfig.pay_at_school_info}
              onChange={(e) => setPaymentConfig({ ...paymentConfig, pay_at_school_info: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div className="flex items-center">
            <label className="flex items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={paymentConfig.unique_code_enabled}
                onChange={(e) => setPaymentConfig({ ...paymentConfig, unique_code_enabled: e.target.checked })}
                className="h-5 w-5"
              />
              <span>Tambahkan kode unik 3 digit pada Transfer Manual</span>
            </label>
          </div>
        </div>

        <button type="submit" disabled={busy} className="pb-btn-primary text-sm">
          {busy ? "Menyimpan…" : "Simpan Pengaturan Pembayaran"}
        </button>
      </form>

      {/* 2. Kapasitas Fisik Sesi Pertunjukan */}
      <section className="rounded border p-6 space-y-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">2. Kapasitas Fisik Sesi Panggung (show_sessions)</h2>

        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded border p-4"
              style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
            >
              <div>
                <p className="font-semibold">{s.sessionName}</p>
                <p className="text-xs tabular-nums" style={{ color: "var(--pb-muted)" }}>
                  Terpesan: {s.bookedCount} / {s.physicalCapacity} kursi · Reservasi Bayar di Sekolah: {s.onsiteReservedCount}
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Number((e.currentTarget.elements.namedItem("cap") as HTMLInputElement).value);
                  void updateSessionCapacity(s, val);
                }}
                className="flex items-center gap-2"
              >
                <label className="sr-only" htmlFor={`cap-${s.id}`}>Kapasitas baru</label>
                <input
                  id={`cap-${s.id}`}
                  name="cap"
                  type="number"
                  min={s.bookedCount}
                  defaultValue={s.physicalCapacity}
                  className="pb-input w-28 text-sm tabular-nums"
                />
                <button type="submit" disabled={busy} className="pb-btn-secondary text-xs">
                  Perbarui Kapasitas
                </button>
              </form>
            </div>
          ))}
        </div>

        <form onSubmit={createSession} className="grid gap-3 border-t pt-4 sm:grid-cols-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
          <input
            aria-label="Nama sesi baru"
            placeholder="Tambah sesi baru (misal Sesi Kelas 11-A)…"
            value={newSessName}
            onChange={(e) => setNewSessName(e.target.value)}
            className="pb-input text-sm sm:col-span-2"
          />
          <select
            aria-label="Tautkan ke kelas"
            value={newSessShowId}
            onChange={(e) => setNewSessShowId(e.target.value)}
            className="pb-input text-sm"
          >
            <option value="">Gabungan (All-Access)</option>
            {shows.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.className}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              aria-label="Kapasitas kursi sesi baru"
              type="number"
              min={1}
              value={newSessCap}
              onChange={(e) => setNewSessCap(Number(e.target.value))}
              className="pb-input w-24 text-sm tabular-nums"
            />
            <button type="submit" disabled={busy} className="pb-btn-secondary flex-1 text-xs">
              + Sesi
            </button>
          </div>
        </form>
      </section>

      {/* 3. Kemasan Produk Tiket (All-Access / Single Show / Bundle / Batch) */}
      <section className="rounded border p-6 space-y-5" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">3. Produk &amp; Batch Harga Tiket (ticket_products)</h2>

        <div className="space-y-3">
          {products.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded border p-4"
              style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
            >
              <div>
                <p className="font-semibold">
                  {p.name}{" "}
                  <span className="ml-1 rounded border px-2 py-0.5 text-xs" style={{ borderColor: "var(--pb-border-subtle)" }}>
                    {p.skuType}
                  </span>
                </p>
                <p className="mt-0.5 text-xs tabular-nums" style={{ color: "var(--pb-muted)" }}>
                  Harga: <strong>{formatIdr(p.priceIdr)}</strong> · Terpesan: {p.soldCount}
                  {p.productQuota !== null ? ` / ${p.productQuota}` : " (mengikuti kapasitas sesi)"} · {p.orderCount} transaksi
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleProductActive(p)}
                className={p.isActive ? "pb-btn-secondary text-xs" : "pb-btn-primary text-xs"}
              >
                {p.isActive ? "Nonaktifkan Produk" : "Aktifkan Produk"}
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={createProduct} className="space-y-4 border-t pt-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
          <h3 className="font-display text-lg font-bold">Tambah Batch / Produk Tiket Baru</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              aria-label="Nama produk tiket baru"
              placeholder="Nama produk (misal Presale 1 / Bundling)…"
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              className="pb-input text-sm"
            />
            <select
              aria-label="Tipe SKU"
              value={newProdSku}
              onChange={(e) => setNewProdSku(e.target.value as SkuType)}
              className="pb-input text-sm"
            >
              <option value="ALL_ACCESS">ALL_ACCESS (Semua Pementasan)</option>
              <option value="SINGLE_SHOW">SINGLE_SHOW (Per Kelas / Sesi)</option>
              <option value="BUNDLE">BUNDLE (Paket Gabungan)</option>
            </select>
            <input
              aria-label="Harga satuan IDR"
              type="number"
              min={0}
              placeholder="Harga IDR…"
              value={newProdPrice}
              onChange={(e) => setNewProdPrice(Number(e.target.value))}
              className="pb-input text-sm tabular-nums"
            />
            <input
              aria-label="Kuota khusus batch (opsional)"
              type="number"
              min={1}
              placeholder="Kuota batch (kosong = ikut sesi)…"
              value={newProdQuota}
              onChange={(e) => setNewProdQuota(e.target.value)}
              className="pb-input text-sm tabular-nums"
            />
          </div>
          <input
            aria-label="Deskripsi singkat produk"
            placeholder="Deskripsi singkat manfaat tiket…"
            value={newProdDesc}
            onChange={(e) => setNewProdDesc(e.target.value)}
            className="pb-input text-sm"
          />
          <div>
            <p className="mb-1.5 text-xs font-semibold">Sesi Panggung yang Dicakup:</p>
            <div className="flex flex-wrap gap-3">
              {sessions.map((s) => {
                const checked = newProdSessions.includes(s.id);
                return (
                  <label key={s.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setNewProdSessions((prev) => [...prev, s.id]);
                        else setNewProdSessions((prev) => prev.filter((id) => id !== s.id));
                      }}
                      className="h-4 w-4"
                    />
                    <span>{s.sessionName}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <button type="submit" disabled={busy} className="pb-btn-primary text-sm">
            Tambah Produk Tiket
          </button>
        </form>
      </section>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { AlertTriGlyph, CheckSealGlyph } from "@/components/icons/StageIcons";
import { formatIdr } from "@/lib/format";
import { parseQrisPayload, generateDynamicQris } from "@/lib/services/qris";
import type {
  AntiBotMode,
  BankAccountItem,
  ManualTransferContact,
  MdrMode,
  PaymentConfig,
  PaymentMethod,
  QrisProviderId,
} from "@/types/domain";

interface ShowOption {
  id: string;
  className: string;
  title: string;
  slug: string;
}

interface ProviderDiagnostic {
  provider: QrisProviderId;
  enabled: boolean;
  ready: boolean;
  autoVerify?: boolean;
  statusLabel: string;
  detail: string;
}

interface EnvStatus {
  mayarEnvKey?: boolean;
  turnstileEnvConfigured: boolean;
}

interface MethodStat {
  paymentMethod: string;
  status: string;
  totalOrders: number;
  totalAmount: number;
}

type PaymentTab = "general" | "qris" | "manual" | "onsite_antibot";

const PROVIDER_META: Record<QrisProviderId, { title: string; subtitle: string }> = {
  MAYAR: {
    title: "Mayar.id QRIS Otomatis (Akun Perorangan KTP)",
    subtitle: "Tanpa PT/CV, punya Sandbox gratis di mayar.io, otomatis lunas tanpa HP standby",
  },
  QRIS_DYNAMIC: {
    title: "QRIS Pribadi / Sekolah Dinamis (0% Biaya Admin)",
    subtitle: "Nominal unik otomatis terkunci di kode QRIS + auto-lunas via Notifikasi HP",
  },
  QRIS_STATIC: {
    title: "QRIS Statis (Gambar Cadangan)",
    subtitle: "Menampilkan foto QRIS panitia jika jalur utama tidak digunakan",
  },
};

export default function AdminPaymentSystemPage() {
  const [activeTab, setActiveTab] = useState<PaymentTab>("general");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [shows, setShows] = useState<ShowOption[]>([]);
  const [diagnostics, setDiagnostics] = useState<{
    activePrimary: QrisProviderId | null;
    providers: ProviderDiagnostic[];
  } | null>(null);
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null);
  const [stats, setStats] = useState<MethodStat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState(false);

  // Live QRIS preview & decoder states
  const [samplePreviewQr, setSamplePreviewQr] = useState<string>("");
  const [samplePreviewAmount, setSamplePreviewAmount] = useState<number>(35000);
  const [decodingQrImg, setDecodingQrImg] = useState(false);
  const [uploadingStaticQris, setUploadingStaticQris] = useState(false);
  const [testingQris, setTestingQris] = useState(false);
  const [testingAntibot, setTestingAntibot] = useState(false);
  const [mutasiTestText, setMutasiTestText] = useState("Pembayaran QRIS diterima sebesar Rp 35.123");
  const [simulatingMutasi, setSimulatingMutasi] = useState(false);
  const [mutasiResult, setMutasiResult] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [antibotTestResult, setAntibotTestResult] = useState<{
    activeEngine: string;
    cloudflareReady: boolean;
    builtinChallengeVerified: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/payment", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat pengaturan sistem pembayaran.");
        return;
      }
      setConfig(data.paymentConfig ?? null);
      setShows(data.shows ?? []);
      setDiagnostics(data.diagnostics ?? null);
      setEnvStatus(data.envStatus ?? null);
      setStats(data.stats ?? []);
    } catch {
      setError("Koneksi ke server terganggu saat memuat sistem pembayaran.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const parsedQris = useMemo(() => {
    const raw = config?.qris_config?.qris_static_payload?.trim() ?? "";
    if (!raw) return null;
    return parseQrisPayload(raw);
  }, [config?.qris_config?.qris_static_payload]);

  // Live dynamic QR preview whenever payload or sample amount changes
  useEffect(() => {
    const raw = config?.qris_config?.qris_static_payload?.trim() ?? "";
    if (!raw || !parsedQris?.valid) {
      setSamplePreviewQr("");
      return;
    }
    try {
      const dynamicStr = generateDynamicQris(raw, samplePreviewAmount);
      QRCode.toDataURL(dynamicStr, {
        width: 220,
        margin: 2,
        color: { dark: "#16110D", light: "#FFFFFF" },
      })
        .then(setSamplePreviewQr)
        .catch(() => setSamplePreviewQr(""));
    } catch {
      setSamplePreviewQr("");
    }
  }, [config?.qris_config?.qris_static_payload, parsedQris?.valid, samplePreviewAmount]);

  async function handleSave(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/payment", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan pengaturan sistem pembayaran.");
        return;
      }
      setConfig(data.paymentConfig);
      setDiagnostics(data.diagnostics ?? null);
      setNotice("Seluruh pengaturan Sistem Pembayaran berhasil disimpan dan langsung aktif di halaman beli tiket.");
    } catch {
      setError("Koneksi terputus saat menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  }

  // Decode an uploaded QRIS image in browser via jsQR to extract raw EMVCo string
  async function handleDecodeQrisImage(file: File) {
    if (!config?.qris_config) return;
    setDecodingQrImg(true);
    setError(null);
    setNotice(null);
    try {
      const imgUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Gagal membaca gambar QRIS."));
        el.src = imgUrl;
      });
      const canvas = document.createElement("canvas");
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas browser tidak tersedia.");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(imgUrl);

      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setError(
          "Kode QR tidak terbaca dari gambar tersebut. Pastikan gambar QRIS tajam, tidak terpotong, atau tempel string QRIS secara manual."
        );
        return;
      }

      const check = parseQrisPayload(decoded.data);
      if (!check.valid) {
        setError(`QR terbaca tetapi bukan format QRIS EMVCo yang valid: ${check.error}`);
        return;
      }

      setConfig({
        ...config,
        qris_config: {
          ...config.qris_config,
          qris_static_payload: decoded.data.trim(),
          qris_merchant_name: check.merchantName || config.qris_config.qris_merchant_name,
          qris_merchant_city: check.merchantCity || config.qris_config.qris_merchant_city,
          qris_nmid: check.nmid || config.qris_config.qris_nmid,
        },
      });
      setNotice(
        `Berhasil mengekstrak QRIS merchant "${check.merchantName}" (${check.merchantCity || "ID"}). Jangan lupa klik Simpan Pengaturan.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memindai gambar QRIS.");
    } finally {
      setDecodingQrImg(false);
    }
  }

  async function handleUploadStaticQrisImage(file: File) {
    if (!config?.qris_config) return;
    setUploadingStaticQris(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", "qris");
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah gambar QRIS statis.");
        return;
      }
      setConfig({
        ...config,
        qris_config: {
          ...config.qris_config,
          qris_static_image_url: data.publicUrl,
          qris_static_enabled: true,
        },
      });
      setNotice("Gambar QRIS statis berhasil diunggah. Klik Simpan Pengaturan agar langsung aktif.");
    } catch {
      setError("Koneksi terganggu saat mengunggah gambar QRIS.");
    } finally {
      setUploadingStaticQris(false);
    }
  }

  async function runQrisTest() {
    setTestingQris(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_qris" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menjalankan uji failover QRIS.");
      } else {
        setDiagnostics(data.diagnostics);
        setNotice(
          `Diagnostik selesai. Jalur QRIS utama yang siap aktif saat ini: ${
            data.diagnostics?.activePrimary ?? "Belum ada"
          }.`
        );
      }
    } catch {
      setError("Gagal menghubungi server untuk uji QRIS.");
    } finally {
      setTestingQris(false);
    }
  }

  async function generateMutasiSecret() {
    if (!config?.qris_config) return;
    try {
      const res = await fetch("/api/admin/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_mutasi_secret" }),
      });
      const data = await res.json();
      if (res.ok && data.secret) {
        setConfig({
          ...config,
          qris_config: {
            ...config.qris_config,
            qris_auto_mutasi_enabled: true,
            qris_unique_code_enabled: true,
            qris_mutasi_secret: data.secret,
          },
        });
        setNotice("Token rahasia Auto-Notif HP baru dibuat. Klik Simpan Semua Pengaturan untuk mengaktifkan.");
      }
    } catch {
      setError("Gagal membuat token rahasia.");
    }
  }

  async function runSimulateMutasi() {
    setSimulatingMutasi(true);
    setMutasiResult(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "simulate_qris_mutasi",
          notificationText: mutasiTestText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menjalankan simulasi notifikasi.");
      } else if (data.matched) {
        setMutasiResult(
          `BERHASIL AUTO-LUNAS! Pesanan ${data.bookingCode} (${formatIdr(data.totalIdr)}) otomatis berubah menjadi LUNAS!`
        );
      } else {
        setMutasiResult(
          `Nominal terbaca: ${(data.extractedAmounts ?? []).map((n: number) => formatIdr(n)).join(", ") || "tidak ada"}. ${data.reason ?? "Belum ada pesanan QRIS pending dengan nominal tersebut."}`
        );
      }
    } catch {
      setError("Koneksi terputus saat menguji simulasi notifikasi.");
    } finally {
      setSimulatingMutasi(false);
    }
  }

  function copyHelper(label: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedText(label);
    window.setTimeout(() => setCopiedText(null), 2000);
  }

  async function runAntibotTest() {
    setTestingAntibot(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_turnstile" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menguji verifikasi keamanan.");
      } else {
        setAntibotTestResult({
          activeEngine: data.activeEngine,
          cloudflareReady: data.cloudflareReady,
          builtinChallengeVerified: data.builtinChallengeVerified,
        });
        setNotice(`Uji Verifikasi Keamanan berhasil: ${data.activeEngine}.`);
      }
    } catch {
      setError("Gagal menghubungi server untuk uji Anti-Bot.");
    } finally {
      setTestingAntibot(false);
    }
  }

  function moveProvider(index: number, direction: -1 | 1) {
    if (!config?.qris_config) return;
    const nextOrder = [...config.qris_config.providers_order];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= nextOrder.length) return;
    [nextOrder[index], nextOrder[targetIdx]] = [nextOrder[targetIdx], nextOrder[index]];
    setConfig({
      ...config,
      qris_config: { ...config.qris_config, providers_order: nextOrder },
    });
  }

  function addBankAccount() {
    if (!config) return;
    const current = config.bank_accounts ?? [];
    const next: BankAccountItem = {
      id: `bank-${Date.now().toString(36)}`,
      bank_name: "",
      account_number: "",
      account_holder: "",
      note: "",
      is_active: true,
    };
    setConfig({ ...config, bank_accounts: [...current, next] });
  }

  function updateBankAccount(idx: number, patch: Partial<BankAccountItem>) {
    if (!config) return;
    const next = [...(config.bank_accounts ?? [])];
    next[idx] = { ...next[idx], ...patch };
    const primary = next.find((b) => b.is_active) ?? next[0];
    setConfig({
      ...config,
      bank_accounts: next,
      bank_name: primary?.bank_name ?? config.bank_name,
      bank_account_number: primary?.account_number ?? config.bank_account_number,
      bank_account_holder: primary?.account_holder ?? config.bank_account_holder,
    });
  }

  function removeBankAccount(idx: number) {
    if (!config) return;
    const current = config.bank_accounts ?? [];
    if (current.length <= 1) return;
    const next = current.filter((_, i) => i !== idx);
    setConfig({ ...config, bank_accounts: next });
  }

  function addContact() {
    if (!config) return;
    const current = config.manual_transfer_contacts ?? [];
    const next: ManualTransferContact = {
      id: `contact-${Date.now().toString(36)}`,
      name: `Narahubung ${current.length + 1}`,
      role_label: "Narahubung Konfirmasi Transfer",
      whatsapp: "628",
      assigned_show_ids: [],
      is_default: false,
      is_active: true,
      note: "",
    };
    setConfig({ ...config, manual_transfer_contacts: [...current, next] });
  }

  function updateContact(idx: number, patch: Partial<ManualTransferContact>) {
    if (!config) return;
    const next = [...(config.manual_transfer_contacts ?? [])];
    next[idx] = { ...next[idx], ...patch };
    setConfig({ ...config, manual_transfer_contacts: next });
  }

  function toggleContactShow(contactIdx: number, showId: string) {
    if (!config) return;
    const contacts = [...(config.manual_transfer_contacts ?? [])];
    const target = contacts[contactIdx];
    const exists = target.assigned_show_ids.includes(showId);
    contacts[contactIdx] = {
      ...target,
      assigned_show_ids: exists
        ? target.assigned_show_ids.filter((id) => id !== showId)
        : [...target.assigned_show_ids, showId],
    };
    setConfig({ ...config, manual_transfer_contacts: contacts });
  }

  function removeContact(idx: number) {
    if (!config) return;
    const next = (config.manual_transfer_contacts ?? []).filter((_, i) => i !== idx);
    setConfig({ ...config, manual_transfer_contacts: next });
  }

  function applyThreeTwoSplitPreset() {
    if (!config || shows.length === 0) return;
    const firstThree = shows.slice(0, 3).map((s) => s.id);
    const lastTwo = shows.slice(3, 5).map((s) => s.id);
    const existing = config.manual_transfer_contacts ?? [];

    const contactA: ManualTransferContact = existing[0]
      ? { ...existing[0], assigned_show_ids: firstThree, is_active: true }
      : {
          id: "contact-a",
          name: "Narahubung A (Bendahara Tim 1)",
          role_label: "Narahubung Konfirmasi Transfer",
          whatsapp: "6281200000001",
          assigned_show_ids: firstThree,
          is_default: true,
          is_active: true,
          note: "Menangani 3 kelas pertama.",
        };

    const contactB: ManualTransferContact = existing[1]
      ? { ...existing[1], assigned_show_ids: lastTwo, is_active: true }
      : {
          id: "contact-b",
          name: "Narahubung B (Bendahara Tim 2)",
          role_label: "Narahubung Konfirmasi Transfer",
          whatsapp: "6281200000002",
          assigned_show_ids: lastTwo,
          is_default: true,
          is_active: true,
          note: "Menangani 2 kelas berikutnya.",
        };

    setConfig({
      ...config,
      manual_transfer_contacts: [contactA, contactB, ...existing.slice(2)],
    });
    setNotice("Pembagian 3 kelas (Narahubung 1) + 2 kelas (Narahubung 2) diterapkan. Klik Simpan untuk menerapkan.");
  }

  const classCoverage = useMemo(() => {
    const activeContacts = (config?.manual_transfer_contacts ?? []).filter((c) => c.is_active);
    return shows.map((sh) => ({
      show: sh,
      handlers: activeContacts.filter((c) => c.assigned_show_ids.includes(sh.id)),
    }));
  }, [config?.manual_transfer_contacts, shows]);

  const coveredCount = classCoverage.filter((c) => c.handlers.length > 0).length;

  const summaryCounts = useMemo(() => {
    let pendingQris = 0;
    let pendingManual = 0;
    let reservedOnsite = 0;
    let paidTotal = 0;
    for (const s of stats) {
      if (s.status === "PENDING_PG") pendingQris += s.totalOrders;
      if (s.status === "PENDING_MANUAL") pendingManual += s.totalOrders;
      if (s.status === "RESERVED_ONSITE") reservedOnsite += s.totalOrders;
      if (s.status === "PAID" || s.status === "REDEEMED") paidTotal += s.totalOrders;
    }
    return { pendingQris, pendingManual, reservedOnsite, paidTotal };
  }, [stats]);

  if (loading || !config || !config.qris_config || !config.antibot_config) {
    return (
      <p className="text-sm" style={{ color: "var(--pb-muted)" }}>
        Memuat pengaturan Sistem Pembayaran…
      </p>
    );
  }

  const qris = config.qris_config;
  const antibot = config.antibot_config;
  const activeChannelsCount = [
    config.pg_auto_enabled,
    config.manual_transfer_enabled,
    config.pay_at_school_enabled,
  ].filter(Boolean).length;

  return (
    <div className="space-y-6 pb-20">
      {/* Header + Top Save CTA */}
      <div
        className="flex flex-wrap items-start justify-between gap-4 border-b pb-5"
        style={{ borderColor: "var(--pb-border-subtle)" }}
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--pb-accent)" }}>
            Pusat Kontrol Transaksi
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold">Sistem Pembayaran</h1>
          <p className="mt-1 max-w-2xl text-sm" style={{ color: "var(--pb-muted)" }}>
            Atur seluruh metode pembayaran halaman beli tiket secara terpusat: QRIS multi-provider dengan failover otomatis, rekening &amp; narahubung transfer manual per kelas, kuota bayar di sekolah, hingga verifikasi keamanan anti-bot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/admin/tickets" className="pb-btn-secondary text-xs no-underline">
            Kelola Tiket &amp; Sesi
          </Link>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="pb-btn-primary text-sm"
          >
            {saving ? "Menyimpan Pengaturan…" : "Simpan Semua Pengaturan"}
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border p-4 text-sm font-semibold"
          style={{
            backgroundColor: "var(--pb-danger-bg)",
            borderColor: "var(--pb-danger)",
            color: "var(--pb-danger)",
          }}
        >
          <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border p-4 text-sm font-semibold"
          style={{
            backgroundColor: "var(--pb-success-bg)",
            borderColor: "var(--pb-success)",
            color: "var(--pb-success)",
          }}
        >
          <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Live Status KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="rounded-lg border p-4"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
            Jalur Pembayaran Aktif
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {activeChannelsCount} / 3 Jalur
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
            Lunas: {summaryCounts.paidTotal} · Menunggu: {summaryCounts.pendingQris + summaryCounts.pendingManual + summaryCounts.reservedOnsite}
          </p>
        </div>

        <div
          className="rounded-lg border p-4"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
            Mesin QRIS Utama
          </p>
          <p className="mt-1 font-display text-xl font-bold">
            {diagnostics?.activePrimary ? PROVIDER_META[diagnostics.activePrimary].title : "Belum Siap"}
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
            Failover otomatis: {qris.auto_failover_enabled ? "Aktif" : "Nonaktif"}
          </p>
        </div>

        <div
          className="rounded-lg border p-4"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
            Narahubung Transfer Manual
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums">
            {(config.manual_transfer_contacts ?? []).filter((c) => c.is_active).length} Kontak
          </p>
          <p
            className="mt-1 text-xs font-semibold"
            style={{ color: coveredCount === shows.length ? "var(--pb-success)" : "var(--pb-warning)" }}
          >
            {coveredCount} / {shows.length} kelas sudah ditangani
          </p>
        </div>

        <div
          className="rounded-lg border p-4"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
            Verifikasi Keamanan Anti-Bot
          </p>
          <p className="mt-1 font-display text-xl font-bold">
            {!antibot.enabled
              ? "Nonaktif"
              : antibot.mode === "BUILTIN_CHALLENGE"
                ? "Verifikasi Mandiri"
                : antibot.turnstile_site_key || envStatus?.turnstileEnvConfigured
                  ? "Cloudflare Turnstile"
                  : "Otomatis (Mandiri)"}
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
            Proteksi checkout dari bot spam
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Bagian Sistem Pembayaran"
        className="flex flex-wrap gap-2 border-b pb-3"
        style={{ borderColor: "var(--pb-border-subtle)" }}
      >
        {(
          [
            { key: "general", label: "1. Jalur Bayar & Biaya" },
            { key: "qris", label: "2. QRIS & Failover Otomatis" },
            { key: "manual", label: "3. Transfer Manual & Narahubung" },
            { key: "onsite_antibot", label: "4. Bayar di Sekolah & Anti-Bot" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold transition-colors"
              style={{
                backgroundColor: active ? "var(--pb-accent)" : "var(--pb-surface)",
                borderColor: active ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                color: active ? "var(--pb-cta-text)" : "var(--pb-text)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GENERAL & FEES */}
      {activeTab === "general" ? (
        <div className="space-y-6">
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <h2 className="font-display text-2xl font-bold">Aktivasi Metode Pembayaran di Halaman Beli Tiket</h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <label
                className="flex items-start gap-3 rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: config.pg_auto_enabled ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                }}
              >
                <input
                  type="checkbox"
                  checked={config.pg_auto_enabled}
                  onChange={(e) => setConfig({ ...config, pg_auto_enabled: e.target.checked })}
                  className="mt-1 h-5 w-5"
                />
                <div>
                  <span className="block text-sm font-bold">QRIS / Pembayaran Otomatis</span>
                  <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                    QRIS Dinamis (nominal otomatis) &amp; QRIS Statis cadangan dengan verifikasi otomatis tanpa daftar bisnis.
                  </span>
                </div>
              </label>

              <label
                className="flex items-start gap-3 rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: config.manual_transfer_enabled ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                }}
              >
                <input
                  type="checkbox"
                  checked={config.manual_transfer_enabled}
                  onChange={(e) =>
                    setConfig({ ...config, manual_transfer_enabled: e.target.checked })
                  }
                  className="mt-1 h-5 w-5"
                />
                <div>
                  <span className="block text-sm font-bold">Transfer Bank Manual</span>
                  <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                    Pembeli transfer ke rekening panitia, unggah bukti, dan bisa menghubungi narahubung kelas.
                  </span>
                </div>
              </label>

              <label
                className="flex items-start gap-3 rounded-lg border p-4"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: config.pay_at_school_enabled ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                }}
              >
                <input
                  type="checkbox"
                  checked={config.pay_at_school_enabled}
                  onChange={(e) =>
                    setConfig({ ...config, pay_at_school_enabled: e.target.checked })
                  }
                  className="mt-1 h-5 w-5"
                />
                <div>
                  <span className="block text-sm font-bold">Bayar di Sekolah</span>
                  <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                    Mengunci kuota terlebih dahulu dan dilunasi tunai di sekolah / loket Hari-H.
                  </span>
                </div>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pay-default-method" className="mb-1.5 block text-xs font-semibold">
                  Metode Bawaan Terpilih di Halaman Beli Tiket
                </label>
                <select
                  id="pay-default-method"
                  value={config.default_payment_method ?? "PG_AUTO"}
                  onChange={(e) =>
                    setConfig({ ...config, default_payment_method: e.target.value as PaymentMethod })
                  }
                  className="pb-input text-sm"
                >
                  <option value="PG_AUTO">QRIS / Pembayaran Otomatis</option>
                  <option value="MANUAL_TRANSFER">Transfer Bank Manual</option>
                  <option value="PAY_AT_SCHOOL">Bayar di Sekolah</option>
                </select>
              </div>

              <div>
                <label htmlFor="pay-qris-exp" className="mb-1.5 block text-xs font-semibold">
                  Batas Waktu Bayar QRIS (Menit)
                </label>
                <input
                  id="pay-qris-exp"
                  type="number"
                  min={5}
                  max={180}
                  value={config.qris_expiry_minutes ?? 20}
                  onChange={(e) =>
                    setConfig({ ...config, qris_expiry_minutes: Number(e.target.value) })
                  }
                  className="pb-input text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="pay-manual-exp" className="mb-1.5 block text-xs font-semibold">
                  Batas Waktu Transfer Manual (Jam)
                </label>
                <input
                  id="pay-manual-exp"
                  type="number"
                  min={1}
                  max={168}
                  value={config.manual_transfer_deadline_hours ?? 24}
                  onChange={(e) =>
                    setConfig({ ...config, manual_transfer_deadline_hours: Number(e.target.value) })
                  }
                  className="pb-input text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pay-checkout-note" className="mb-1.5 block text-xs font-semibold">
                Pengumuman / Catatan Pembayaran di Halaman Beli Tiket (Opsional)
              </label>
              <textarea
                id="pay-checkout-note"
                rows={2}
                placeholder="Contoh: Jika mengalami kendala QRIS, silakan pindah ke Transfer Manual atau hubungi narahubung kelas."
                value={config.checkout_payment_note ?? ""}
                onChange={(e) => setConfig({ ...config, checkout_payment_note: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
          </section>

          {/* MDR Fee Section + Live Calculator */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <h2 className="font-display text-2xl font-bold">Pengaturan Biaya Layanan (MDR QRIS / Gateway)</h2>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cfg-mdr-mode" className="mb-1.5 block text-xs font-semibold">
                  Pembebanan Biaya Layanan
                </label>
                <select
                  id="cfg-mdr-mode"
                  value={config.mdr_mode}
                  onChange={(e) => setConfig({ ...config, mdr_mode: e.target.value as MdrMode })}
                  className="pb-input text-sm"
                >
                  <option value="BUYER_PAYS">Dibebankan ke Pembeli (Transparan)</option>
                  <option value="ORGANIZER_PAYS">Ditanggung Panitia (Rp 0 bagi Pembeli)</option>
                </select>
              </div>
              <div>
                <label htmlFor="cfg-mdr-pct" className="mb-1.5 block text-xs font-semibold">
                  Tarif Persentase (%)
                </label>
                <input
                  id="cfg-mdr-pct"
                  type="number"
                  step="0.1"
                  min={0}
                  max={15}
                  value={config.mdr_percent}
                  onChange={(e) => setConfig({ ...config, mdr_percent: Number(e.target.value) })}
                  className="pb-input text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cfg-mdr-fix" className="mb-1.5 block text-xs font-semibold">
                  Biaya Tetap per Transaksi (IDR)
                </label>
                <input
                  id="cfg-mdr-fix"
                  type="number"
                  min={0}
                  value={config.mdr_fixed_idr}
                  onChange={(e) => setConfig({ ...config, mdr_fixed_idr: Number(e.target.value) })}
                  className="pb-input text-sm tabular-nums"
                />
              </div>
            </div>

            <div
              className="rounded-lg border p-4"
              style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
            >
              <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                Simulasi Perhitungan Nominal QRIS (Live)
              </p>
              <div className="mt-2 grid gap-3 text-xs sm:grid-cols-3">
                {[35000, 70000, 175000].map((sampleSub) => {
                  const fee =
                    config.mdr_mode === "BUYER_PAYS"
                      ? Math.ceil((sampleSub * config.mdr_percent) / 100) + config.mdr_fixed_idr
                      : 0;
                  return (
                    <div key={sampleSub} className="rounded border p-2.5" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <p style={{ color: "var(--pb-muted)" }}>Subtotal {formatIdr(sampleSub)}</p>
                      <p className="mt-0.5 tabular-nums">Biaya: {formatIdr(fee)}</p>
                      <p className="font-bold tabular-nums" style={{ color: "var(--pb-text)" }}>
                        Total Bayar: {formatIdr(sampleSub + fee)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 2: QRIS & MULTI-PROVIDER FAILOVER */}
      {activeTab === "qris" ? (
        <div className="space-y-6">
          {/* Beginner-Friendly Quick Guide for Pure No-Business-KYC Automatic QRIS */}
          <section
            className="rounded-xl border-2 p-6 space-y-4"
            style={{
              backgroundColor: "var(--pb-surface)",
              borderColor: "var(--pb-accent)",
            }}
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--pb-accent)" }}>
                QRIS Otomatis Aktif (Tanpa PT / CV / Konfirmasi Bisnis)
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold">
                2 Cara Membuat QRIS Otomatis Lunas yang Aktif Sekarang
              </h2>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                Pilih <strong>Mayar.id</strong> (khusus perorangan/event cukup KTP, punya Sandbox gratis &amp; tidak perlu HP standby) <strong>ATAU</strong> pakai <strong>QRIS Pribadi / Sekolah + Auto-Notif HP</strong> (0% biaya admin, semua QRIS GoPay Merchant / DANA Bisnis / BCA / BRI). Jika jalur #1 gagal, otomatis pindah ke cadangan!
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div
                className="rounded-lg border p-4 space-y-1.5 text-xs"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <p className="font-bold text-sm" style={{ color: "var(--pb-accent)" }}>
                  Cara 1: Mayar.id (Paling Praktis, Tanpa HP Standby)
                </p>
                <ol className="list-decimal space-y-1 pl-4" style={{ color: "var(--pb-muted)" }}>
                  <li>Daftar akun personal di <strong>mayar.id</strong> (cukup KTP, tanpa PT/CV) atau tes gratis dulu di <strong>web.mayar.io</strong></li>
                  <li>Buka menu <strong>Settings → API Keys</strong> → buat API Key (Read &amp; Write) lalu salin</li>
                  <li>Tempel di bagian <strong>C. Mayar.id</strong> di bawah, centang Aktifkan, lalu Simpan — selesai!</li>
                </ol>
              </div>

              <div
                className="rounded-lg border p-4 space-y-1.5 text-xs"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <p className="font-bold text-sm" style={{ color: "var(--pb-accent)" }}>
                  Cara 2: QRIS Pribadi + Auto-Notif HP (0% Biaya Admin)
                </p>
                <ol className="list-decimal space-y-1 pl-4" style={{ color: "var(--pb-muted)" }}>
                  <li>Unggah foto QRIS panitia (GoPay Merchant / DANA Bisnis / ShopeePay / BCA / BRI) di bagian A</li>
                  <li>Klik <strong>Buat Token Rahasia Baru</strong> lalu klik <strong>Simpan</strong></li>
                  <li>Pasang URL &amp; JSON ke app gratis <strong>MacroDroid</strong> di HP Android penerima QRIS — uang masuk langsung <strong>OTOMATIS LUNAS</strong> dalam 1 detik!</li>
                </ol>
              </div>
            </div>
          </section>

          {/* Priority & Failover Control */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Rantai Failover QRIS (Otomatis Pindah Jika 1 Jalur Gagal)
                </h2>
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  Sistem akan mencoba jalur QRIS dari urutan #1 ke bawah. Jika jalur utama gagal, timeout, atau belum dikonfigurasi, sistem langsung berpindah ke jalur cadangan berikutnya agar pembeli selalu bisa membayar QRIS.
                </p>
              </div>
              <button
                type="button"
                disabled={testingQris}
                onClick={() => void runQrisTest()}
                className="pb-btn-secondary text-xs"
              >
                {testingQris ? "Menguji…" : "Uji Rantai Failover QRIS"}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="flex items-start gap-3 rounded-lg border p-3.5 text-sm"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <input
                  type="checkbox"
                  checked={qris.auto_failover_enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      qris_config: { ...qris, auto_failover_enabled: e.target.checked },
                    })
                  }
                  className="mt-0.5 h-5 w-5"
                />
                <span>
                  <strong>Aktifkan Failover Otomatis</strong>
                  <span className="block text-xs" style={{ color: "var(--pb-muted)" }}>
                    Jika provider #1 error, otomatis pindah ke provider berikutnya sampai berhasil.
                  </span>
                </span>
              </label>

              <label
                className="flex items-start gap-3 rounded-lg border p-3.5 text-sm"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <input
                  type="checkbox"
                  checked={qris.allow_manual_switch}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      qris_config: { ...qris, allow_manual_switch: e.target.checked },
                    })
                  }
                  className="mt-0.5 h-5 w-5"
                />
                <span>
                  <strong>Izinkan Pembeli Pindah Metode di Halaman QRIS</strong>
                  <span className="block text-xs" style={{ color: "var(--pb-muted)" }}>
                    Tampilkan tombol pindah ke QRIS cadangan atau Transfer Bank Manual bila pembeli kesulitan scan.
                  </span>
                </span>
              </label>
            </div>

            {/* Ordered Priority List */}
            <div className="space-y-2.5">
              {qris.providers_order.map((provId, idx) => {
                const diag = diagnostics?.providers.find((d) => d.provider === provId);
                return (
                  <div
                    key={provId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                    style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums"
                        style={{ borderColor: "var(--pb-accent)", color: "var(--pb-accent)" }}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{PROVIDER_META[provId].title}</p>
                        <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                          {diag?.detail ?? PROVIDER_META[provId].subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {diag ? (
                        <span
                          className="rounded-full border px-2.5 py-0.5 text-xs font-bold"
                          style={{
                            borderColor: diag.ready ? "var(--pb-success)" : "var(--pb-border)",
                            color: diag.ready ? "var(--pb-success)" : "var(--pb-muted)",
                            backgroundColor: diag.ready ? "var(--pb-success-bg)" : "transparent",
                          }}
                        >
                          {diag.statusLabel}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveProvider(idx, -1)}
                        className="rounded border px-2.5 py-1 text-xs font-bold disabled:opacity-40"
                        style={{ borderColor: "var(--pb-border)" }}
                        title="Naikkan prioritas"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === qris.providers_order.length - 1}
                        onClick={() => moveProvider(idx, 1)}
                        className="rounded border px-2.5 py-1 text-xs font-bold disabled:opacity-40"
                        style={{ borderColor: "var(--pb-border)" }}
                        title="Turunkan prioritas"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Provider 1: QRIS Dinamis EMVCo (Always works!) */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold">
                  A. QRIS Dinamis EMVCo (Nominal Otomatis Tanpa KYC)
                </h3>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  Unggah gambar QRIS merchant panitia (GoPay Merchant / DANA Bisnis / Bank) untuk otomatis mengekstrak kode EMVCo, atau tempel teks QRIS-nya. Nominal tiap transaksi otomatis dimasukkan ke QR!
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={qris.qris_dynamic_enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      qris_config: { ...qris, qris_dynamic_enabled: e.target.checked },
                    })
                  }
                  className="h-5 w-5"
                />
                <span>Aktifkan</span>
              </label>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <div
                  className="rounded-lg border p-4"
                  style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
                >
                  <label htmlFor="qris-scan-upload" className="block text-xs font-bold">
                    Cara Cepat: Unggah Gambar QRIS Sekolah/Panitia untuk Scan Kode Otomatis
                  </label>
                  <input
                    id="qris-scan-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={decodingQrImg}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleDecodeQrisImage(f);
                    }}
                    className="pb-input mt-2 text-xs"
                  />
                  {decodingQrImg ? (
                    <p className="mt-1 text-xs" style={{ color: "var(--pb-accent)" }}>
                      Membaca kode EMVCo QRIS dari gambar…
                    </p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="qris-raw-payload" className="mb-1.5 block text-xs font-semibold">
                    Payload String QRIS EMVCo (Diawali 000201…)
                  </label>
                  <textarea
                    id="qris-raw-payload"
                    rows={3}
                    spellCheck={false}
                    placeholder="00020101021126...6304XXXX"
                    value={qris.qris_static_payload ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        qris_config: { ...qris, qris_static_payload: e.target.value },
                      })
                    }
                    className="pb-input font-mono text-xs"
                  />
                  {parsedQris ? (
                    <p
                      className="mt-1.5 text-xs font-semibold"
                      style={{ color: parsedQris.valid ? "var(--pb-success)" : "var(--pb-danger)" }}
                    >
                      {parsedQris.valid
                        ? `Valid! Merchant: ${parsedQris.merchantName} · Kota: ${parsedQris.merchantCity || "-"} · NMID: ${parsedQris.nmid || "-"}`
                        : `Tidak valid: ${parsedQris.error}`}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                      Jika dikosongkan, sistem memakai payload QRIS bawaan agar alur pembayaran tetap bisa diuji. Tempel QRIS asli panitia sebelum penjualan resmi dibuka.
                    </p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="qris-merchant" className="mb-1 block text-xs font-semibold">
                      Nama Merchant
                    </label>
                    <input
                      id="qris-merchant"
                      value={qris.qris_merchant_name ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          qris_config: { ...qris, qris_merchant_name: e.target.value },
                        })
                      }
                      className="pb-input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="qris-city" className="mb-1 block text-xs font-semibold">
                      Kota Merchant
                    </label>
                    <input
                      id="qris-city"
                      value={qris.qris_merchant_city ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          qris_config: { ...qris, qris_merchant_city: e.target.value },
                        })
                      }
                      className="pb-input text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="qris-nmid" className="mb-1 block text-xs font-semibold">
                      NMID (Opsional)
                    </label>
                    <input
                      id="qris-nmid"
                      value={qris.qris_nmid ?? ""}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          qris_config: { ...qris, qris_nmid: e.target.value },
                        })
                      }
                      className="pb-input text-xs"
                    />
                  </div>
                </div>

                {/* Auto-Mutasi Notifikasi HP (0% Fee Auto-Verify for Personal/School QRIS) */}
                <div
                  className="rounded-lg border p-4 space-y-3"
                  style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-accent)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(qris.qris_auto_mutasi_enabled)}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            qris_config: {
                              ...qris,
                              qris_auto_mutasi_enabled: e.target.checked,
                              qris_unique_code_enabled: e.target.checked
                                ? true
                                : qris.qris_unique_code_enabled,
                            },
                          })
                        }
                        className="h-5 w-5"
                      />
                      <span>Aktifkan Auto-Lunas via Notifikasi HP (0% Biaya Admin)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void generateMutasiSecret()}
                      className="pb-btn-secondary text-xs"
                    >
                      Buat Token Rahasia Baru
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                    Setiap pesanan QRIS otomatis ditambah 3 digit kode unik (misal Rp 35.127) yang langsung terkunci di kode QR. Saat HP Android panitia menerima notifikasi pembayaran masuk dari GoPay Merchant / DANA Bisnis / BCA / BRI, aplikasi MacroDroid meneruskan teks notifikasi ke alamat di bawah → tiket langsung <strong>OTOMATIS LUNAS</strong> dalam 1 detik!
                  </p>

                  {qris.qris_auto_mutasi_enabled ? (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label htmlFor="mutasi-secret" className="mb-1 block text-xs font-semibold">
                          Token Rahasia Webhook Notifikasi HP
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="mutasi-secret"
                            type={showSecrets ? "text" : "password"}
                            placeholder="Klik 'Buat Token Rahasia Baru'…"
                            value={qris.qris_mutasi_secret ?? ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                qris_config: { ...qris, qris_mutasi_secret: e.target.value },
                              })
                            }
                            className="pb-input font-mono text-xs flex-1"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              copyHelper(
                                "url",
                                `${typeof window !== "undefined" ? window.location.origin : ""}/api/webhooks/qris-mutasi`
                              )
                            }
                            className="pb-btn-secondary text-xs shrink-0"
                          >
                            {copiedText === "url" ? "Tersalin!" : "Salin URL"}
                          </button>
                        </div>
                      </div>

                      <div className="rounded border p-3 text-xs space-y-1.5" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold">Cara Pasang di MacroDroid (Android — Gratis):</p>
                          <button
                            type="button"
                            onClick={() =>
                              copyHelper(
                                "json",
                                JSON.stringify(
                                  {
                                    secret: qris.qris_mutasi_secret || "ISI_TOKEN_RAHASIA_ANDA",
                                    text: "{not_title} {notification}",
                                  },
                                  null,
                                  2
                                )
                              )
                            }
                            className="underline font-semibold"
                            style={{ color: "var(--pb-accent)" }}
                          >
                            {copiedText === "json" ? "JSON Tersalin!" : "Salin Body JSON"}
                          </button>
                        </div>
                        <p style={{ color: "var(--pb-muted)" }}>
                          1. Trigger: <strong>Notification Received</strong> (pilih app GoPay Merchant / DANA Bisnis / M-Banking Anda)<br />
                          2. Action: <strong>HTTP Request (POST)</strong> ke{" "}
                          <code className="font-mono">/api/webhooks/qris-mutasi</code> (Content-Type: <code className="font-mono">application/json</code>)<br />
                          3. Body JSON: <code className="font-mono">{`{"secret":"TOKEN_ANDA","text":"{not_title} {notification}"}`}</code>
                        </p>
                      </div>

                      {/* Live Notification Simulator right inside Admin */}
                      <div className="rounded border p-3 space-y-2" style={{ borderColor: "var(--pb-border-subtle)" }}>
                        <p className="text-xs font-bold">Uji Simulasi Notifikasi Masuk (Tes Auto-Lunas Sekarang):</p>
                        <div className="flex flex-wrap gap-2">
                          <input
                            aria-label="Teks notifikasi simulasi"
                            value={mutasiTestText}
                            onChange={(e) => setMutasiTestText(e.target.value)}
                            placeholder="Contoh: Pembayaran QRIS masuk Rp 35.247"
                            className="pb-input text-xs flex-1 min-w-[200px]"
                          />
                          <button
                            type="button"
                            disabled={simulatingMutasi}
                            onClick={() => void runSimulateMutasi()}
                            className="pb-btn-primary text-xs"
                          >
                            {simulatingMutasi ? "Mencocokkan…" : "Simulasikan Notif Masuk"}
                          </button>
                        </div>
                        {mutasiResult ? (
                          <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                            {mutasiResult}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Live Dynamic QR Preview */}
              <div
                className="flex flex-col items-center justify-center rounded-lg border p-4 text-center lg:col-span-4"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                  Pratinjau QRIS Dinamis
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="sample-amt" className="text-xs">
                    Uji Nominal:
                  </label>
                  <input
                    id="sample-amt"
                    type="number"
                    min={1000}
                    step={1000}
                    value={samplePreviewAmount}
                    onChange={(e) => setSamplePreviewAmount(Number(e.target.value) || 35000)}
                    className="pb-input w-28 py-1 text-xs tabular-nums"
                  />
                </div>
                {samplePreviewQr ? (
                  <>
                    <img
                      src={samplePreviewQr}
                      alt="Pratinjau QRIS Dinamis"
                      className="mt-3 h-44 w-44 rounded border bg-white p-2"
                    />
                    <p className="mt-2 text-xs font-semibold tabular-nums">
                      {formatIdr(samplePreviewAmount)}
                    </p>
                  </>
                ) : (
                  <p className="mt-6 text-xs" style={{ color: "var(--pb-muted)" }}>
                    Tempel atau pindai QRIS asli untuk melihat pratinjau QR Dinamis live di sini.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Provider 2: QRIS Statis Gambar */}
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold">B. QRIS Statis (Gambar Cadangan)</h3>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  Jika QRIS Dinamis atau Gateway tidak digunakan, pembeli akan melihat gambar QRIS resmi panitia ini.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={qris.qris_static_enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      qris_config: { ...qris, qris_static_enabled: e.target.checked },
                    })
                  }
                  className="h-5 w-5"
                />
                <span>Aktifkan</span>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label htmlFor="qris-static-upload" className="mb-1 block text-xs font-semibold">
                    Unggah Gambar QRIS Statis (PNG / JPG / WebP)
                  </label>
                  <input
                    id="qris-static-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingStaticQris}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadStaticQrisImage(f);
                    }}
                    className="pb-input text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="qris-static-url" className="mb-1 block text-xs font-semibold">
                    Atau URL Gambar QRIS
                  </label>
                  <input
                    id="qris-static-url"
                    placeholder="/uploads/qris-....png"
                    value={qris.qris_static_image_url ?? ""}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        qris_config: { ...qris, qris_static_image_url: e.target.value },
                      })
                    }
                    className="pb-input text-xs"
                  />
                </div>
              </div>

              <div
                className="flex items-center justify-center rounded-lg border p-3"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                {qris.qris_static_image_url ? (
                  <img
                    src={qris.qris_static_image_url}
                    alt="Gambar QRIS Statis Panitia"
                    className="max-h-44 rounded object-contain"
                  />
                ) : (
                  <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                    Belum ada gambar QRIS statis terpasang.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Provider C: Mayar.id (Personal KTP Indonesian Payment Platform — Active & Free Sandbox!) */}
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-bold">
                  C. Mayar.id QRIS Otomatis (Akun Personal KTP — Tanpa PT/CV)
                </h3>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  Platform pembayaran Indonesia khusus event &amp; perorangan. Cukup masukkan 1 API Key — status lunas dicek otomatis begitu pembeli kembali ke halaman tiket (dan juga mendukung webhook).
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={Boolean(qris.mayar_enabled)}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      qris_config: { ...qris, mayar_enabled: e.target.checked },
                    })
                  }
                  className="h-4 w-4"
                />
                <span>Aktifkan</span>
              </label>
            </div>

            {envStatus?.mayarEnvKey ? (
              <p className="text-xs font-semibold" style={{ color: "var(--pb-success)" }}>
                Kunci MAYAR_API_KEY terdeteksi di environment server.
              </p>
            ) : null}

            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={Boolean(qris.mayar_is_production)}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    qris_config: { ...qris, mayar_is_production: e.target.checked },
                  })
                }
                className="h-4 w-4"
              />
              <span>Mode Produksi (web.mayar.id) — Hilangkan centang untuk Sandbox uji coba gratis (web.mayar.io)</span>
            </label>

            <div>
              <label htmlFor="mayar-key" className="mb-1 block text-xs font-semibold">
                API Key Mayar (Read &amp; Write)
              </label>
              <input
                id="mayar-key"
                type={showSecrets ? "text" : "password"}
                placeholder="Salin API Key dari web.mayar.id/api-keys atau web.mayar.io/api-keys…"
                value={qris.mayar_api_key ?? ""}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    qris_config: { ...qris, mayar_api_key: e.target.value },
                  })
                }
                className="pb-input font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                Webhook Opsional Mayar: <code className="font-mono">/api/webhooks/payment</code> (tanpa webhook pun tetap otomatis lunas saat pembeli kembali ke tiket).
              </p>
              <button
                type="button"
                onClick={() => setShowSecrets((s) => !s)}
                className="text-xs font-semibold underline shrink-0"
                style={{ color: "var(--pb-accent)" }}
              >
                {showSecrets ? "Sembunyikan Kunci" : "Tampilkan Kunci"}
              </button>
            </div>
          </section>

          <section
            className="rounded-xl border p-6 space-y-3"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <label htmlFor="qris-instr" className="block font-display text-lg font-bold">
              Instruksi Pembayaran QRIS untuk Pembeli
            </label>
            <textarea
              id="qris-instr"
              rows={2}
              value={qris.qris_instructions ?? ""}
              onChange={(e) =>
                setConfig({
                  ...config,
                  qris_config: { ...qris, qris_instructions: e.target.value },
                })
              }
              className="pb-input text-sm"
            />
          </section>
        </div>
      ) : null}

      {/* TAB 3: MANUAL TRANSFER & NARAHUBUNG PER KELAS */}
      {activeTab === "manual" ? (
        <div className="space-y-6">
          {/* Bank Accounts Manager */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold">Daftar Rekening Bank Transfer Manual</h2>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  Rekening aktif pertama menjadi rekening utama. Anda dapat menambahkan lebih dari satu rekening bank/e-wallet tujuan.
                </p>
              </div>
              <button type="button" onClick={addBankAccount} className="pb-btn-secondary text-xs">
                + Tambah Rekening
              </button>
            </div>

            <div className="space-y-3">
              {(config.bank_accounts ?? []).map((acc, idx) => (
                <div
                  key={acc.id}
                  className="rounded-lg border p-4 space-y-3"
                  style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                      Rekening #{idx + 1} {idx === 0 ? "(Utama)" : ""}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={acc.is_active}
                          onChange={(e) => updateBankAccount(idx, { is_active: e.target.checked })}
                          className="h-4 w-4"
                        />
                        <span>Aktif</span>
                      </label>
                      {(config.bank_accounts ?? []).length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeBankAccount(idx)}
                          className="text-xs font-semibold underline"
                          style={{ color: "var(--pb-danger)" }}
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      aria-label="Nama Bank"
                      placeholder="Nama Bank (misal BCA / Mandiri / BRI)"
                      value={acc.bank_name}
                      onChange={(e) => updateBankAccount(idx, { bank_name: e.target.value })}
                      className="pb-input text-sm"
                    />
                    <input
                      aria-label="Nomor Rekening"
                      placeholder="Nomor Rekening"
                      value={acc.account_number}
                      onChange={(e) => updateBankAccount(idx, { account_number: e.target.value })}
                      className="pb-input text-sm tabular-nums"
                    />
                    <input
                      aria-label="Atas Nama"
                      placeholder="Atas Nama Pemilik Rekening"
                      value={acc.account_holder}
                      onChange={(e) => updateBankAccount(idx, { account_holder: e.target.value })}
                      className="pb-input text-sm"
                    />
                  </div>
                  <input
                    aria-label="Catatan Rekening"
                    placeholder="Catatan tambahan (opsional, misal kode transfer / cabang)"
                    value={acc.note ?? ""}
                    onChange={(e) => updateBankAccount(idx, { note: e.target.value })}
                    className="pb-input text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 border-t pt-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <label className="flex items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={config.unique_code_enabled}
                  onChange={(e) => setConfig({ ...config, unique_code_enabled: e.target.checked })}
                  className="h-5 w-5"
                />
                <span>Tambahkan kode unik 3 digit otomatis pada nominal Transfer Manual</span>
              </label>
              <div>
                <label htmlFor="manual-instr" className="mb-1 block text-xs font-semibold">
                  Instruksi Transfer Manual
                </label>
                <textarea
                  id="manual-instr"
                  rows={2}
                  value={config.manual_transfer_instructions ?? ""}
                  onChange={(e) =>
                    setConfig({ ...config, manual_transfer_instructions: e.target.value })
                  }
                  className="pb-input text-xs"
                />
              </div>
            </div>
          </section>

          {/* Narahubung Per Kelas Manager */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Narahubung Konfirmasi WA (QRIS &amp; Transfer Manual Per Kelas)
                </h2>
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  Atur nomor WhatsApp narahubung dan tentukan kelas mana saja yang ditangani oleh masing-masing narahubung (misal Narahubung A menangani 3 kelas dan Narahubung B menangani 2 kelas). Saat pembeli memilih drama/kelas pada metode Transfer Manual maupun QRIS, tombol konfirmasi otomatis diarahkan ke WhatsApp narahubung kelas terkait.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={applyThreeTwoSplitPreset}
                  className="pb-btn-secondary text-xs"
                >
                  Bagi Otomatis 3 Kelas + 2 Kelas
                </button>
                <button type="button" onClick={addContact} className="pb-btn-primary text-xs">
                  + Tambah Narahubung
                </button>
              </div>
            </div>

            {/* Live Class Coverage Matrix */}
            <div
              className="rounded-lg border p-4"
              style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
            >
              <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                Ringkasan Pembagian Kelas ({coveredCount} dari {shows.length} kelas ditangani)
              </p>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {classCoverage.map(({ show, handlers }) => (
                  <div
                    key={show.id}
                    className="rounded border p-2.5 text-xs"
                    style={{
                      borderColor:
                        handlers.length > 0 ? "var(--pb-success)" : "var(--pb-warning)",
                      backgroundColor:
                        handlers.length > 0 ? "var(--pb-success-bg)" : "var(--pb-warning-bg)",
                    }}
                  >
                    <p className="font-bold truncate">{show.className}</p>
                    <p className="mt-0.5 truncate" style={{ color: "var(--pb-text)" }}>
                      {handlers.length > 0
                        ? handlers.map((h) => h.name).join(", ")
                        : "Belum ada narahubung"}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Contacts Editor List */}
            <div className="space-y-4">
              {(config.manual_transfer_contacts ?? []).map((contact, idx) => {
                const waClean = contact.whatsapp.replace(/\D/g, "");
                return (
                  <div
                    key={contact.id}
                    className="rounded-xl border p-5 space-y-4"
                    style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border)" }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded px-2 py-0.5 text-xs font-bold"
                          style={{ backgroundColor: "var(--pb-surface)", color: "var(--pb-accent)" }}
                        >
                          Kontak #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                          Menangani {contact.assigned_show_ids.length} kelas
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={contact.is_active}
                            onChange={(e) => updateContact(idx, { is_active: e.target.checked })}
                            className="h-4 w-4"
                          />
                          <span>Aktif</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={contact.is_default}
                            onChange={(e) => updateContact(idx, { is_default: e.target.checked })}
                            className="h-4 w-4"
                          />
                          <span>Narahubung Umum/Cadangan</span>
                        </label>
                        {waClean ? (
                          <a
                            href={`https://wa.me/${waClean}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold underline"
                            style={{ color: "var(--pb-accent)" }}
                          >
                            Tes Link WA
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => removeContact(idx)}
                          className="text-xs font-semibold underline"
                          style={{ color: "var(--pb-danger)" }}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Nama Narahubung</label>
                        <input
                          placeholder="Contoh: Kak Rina (Narahubung Tim A)"
                          value={contact.name}
                          onChange={(e) => updateContact(idx, { name: e.target.value })}
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Nomor WhatsApp</label>
                        <input
                          placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
                          value={contact.whatsapp}
                          onChange={(e) => updateContact(idx, { whatsapp: e.target.value })}
                          className="pb-input text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Label / Peran</label>
                        <input
                          placeholder="Narahubung Konfirmasi Transfer"
                          value={contact.role_label}
                          onChange={(e) => updateContact(idx, { role_label: e.target.value })}
                          className="pb-input text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-semibold">
                        Pilih Kelas yang Ditangani ({contact.assigned_show_ids.length} dipilih):
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                        {shows.map((sh) => {
                          const checked = contact.assigned_show_ids.includes(sh.id);
                          return (
                            <label
                              key={sh.id}
                              className="flex items-center gap-2 rounded border p-2.5 text-xs font-medium cursor-pointer"
                              style={{
                                borderColor: checked ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                                backgroundColor: checked ? "var(--pb-surface)" : "transparent",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleContactShow(idx, sh.id)}
                                className="h-4 w-4 shrink-0"
                              />
                              <span className="truncate">{sh.className}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Catatan / Jam Respon (Opsional)
                      </label>
                      <input
                        placeholder="Contoh: Fast respon pukul 08.00 - 21.00 WIB"
                        value={contact.note ?? ""}
                        onChange={(e) => updateContact(idx, { note: e.target.value })}
                        className="pb-input text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 4: PAY AT SCHOOL & ANTI-BOT */}
      {activeTab === "onsite_antibot" ? (
        <div className="space-y-6">
          {/* Pay at School */}
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <h2 className="font-display text-2xl font-bold">Pengaturan Jalur Bayar di Sekolah</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cfg-cap" className="mb-1.5 block text-xs font-semibold">
                  Batas Kuota Bayar di Sekolah (% dari kapasitas kursi)
                </label>
                <input
                  id="cfg-cap"
                  type="number"
                  min={0}
                  max={100}
                  value={config.onsite_cap_percent}
                  onChange={(e) =>
                    setConfig({ ...config, onsite_cap_percent: Number(e.target.value) })
                  }
                  className="pb-input text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cfg-max-unpaid" className="mb-1.5 block text-xs font-semibold">
                  Maksimal Pesanan Belum Lunas per Nomor WA
                </label>
                <input
                  id="cfg-max-unpaid"
                  type="number"
                  min={1}
                  max={5}
                  value={config.onsite_max_unpaid_per_wa ?? 1}
                  onChange={(e) =>
                    setConfig({ ...config, onsite_max_unpaid_per_wa: Number(e.target.value) })
                  }
                  className="pb-input text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cfg-onsite-info" className="mb-1.5 block text-xs font-semibold">
                Lokasi &amp; Jam Layanan Bayar di Sekolah
              </label>
              <textarea
                id="cfg-onsite-info"
                rows={2}
                value={config.pay_at_school_info}
                onChange={(e) => setConfig({ ...config, pay_at_school_info: e.target.value })}
                className="pb-input text-sm"
              />
            </div>

            <div>
              <label htmlFor="cfg-onsite-deadline" className="mb-1.5 block text-xs font-semibold">
                Catatan Batas Pelunasan
              </label>
              <input
                id="cfg-onsite-deadline"
                value={config.onsite_deadline_note ?? ""}
                onChange={(e) => setConfig({ ...config, onsite_deadline_note: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
          </section>

          {/* Anti-Bot / Cloudflare Turnstile */}
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold">
                  Verifikasi Keamanan Anti-Bot (Cloudflare Turnstile &amp; Mandiri)
                </h2>
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  Melindungi halaman pemesanan tiket dari spam bot. Mendukung Cloudflare Turnstile resmi maupun Verifikasi Keamanan Mandiri (tantangan kriptografi SHA-256 + honeypot) yang langsung bekerja tanpa konfigurasi tambahan.
                </p>
              </div>
              <button
                type="button"
                disabled={testingAntibot}
                onClick={() => void runAntibotTest()}
                className="pb-btn-secondary text-xs"
              >
                {testingAntibot ? "Menguji…" : "Uji Sistem Anti-Bot"}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label
                className="flex items-center gap-3 rounded-lg border p-3.5 text-sm font-semibold"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                <input
                  type="checkbox"
                  checked={antibot.enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      antibot_config: { ...antibot, enabled: e.target.checked },
                    })
                  }
                  className="h-5 w-5"
                />
                <span>Aktifkan Verifikasi Keamanan di Halaman Pesan Tiket</span>
              </label>

              <div>
                <label htmlFor="antibot-mode" className="mb-1 block text-xs font-semibold">
                  Mode Verifikasi Keamanan
                </label>
                <select
                  id="antibot-mode"
                  value={antibot.mode}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      antibot_config: { ...antibot, mode: e.target.value as AntiBotMode },
                    })
                  }
                  className="pb-input text-sm"
                >
                  <option value="AUTO">
                    Otomatis (Cloudflare Turnstile jika kunci terpasang, otomatis pindah ke Mandiri jika belum)
                  </option>
                  <option value="CLOUDFLARE_TURNSTILE">Cloudflare Turnstile</option>
                  <option value="BUILTIN_CHALLENGE">
                    Verifikasi Keamanan Mandiri (Tanpa Pihak Ketiga)
                  </option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cf-sitekey" className="mb-1 block text-xs font-semibold">
                  Cloudflare Turnstile Site Key (Opsional)
                </label>
                <input
                  id="cf-sitekey"
                  placeholder="0x4AAAAAAA..."
                  value={antibot.turnstile_site_key ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      antibot_config: { ...antibot, turnstile_site_key: e.target.value },
                    })
                  }
                  className="pb-input font-mono text-xs"
                />
              </div>

              <div>
                <label htmlFor="cf-secretkey" className="mb-1 block text-xs font-semibold">
                  Cloudflare Turnstile Secret Key (Opsional)
                </label>
                <input
                  id="cf-secretkey"
                  type={showSecrets ? "text" : "password"}
                  placeholder="0x4AAAAAAA..."
                  value={antibot.turnstile_secret_key ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      antibot_config: { ...antibot, turnstile_secret_key: e.target.value },
                    })
                  }
                  className="pb-input font-mono text-xs"
                />
              </div>

              <div>
                <label htmlFor="pow-diff" className="mb-1 block text-xs font-semibold">
                  Tingkat Keamanan Verifikasi Mandiri
                </label>
                <select
                  id="pow-diff"
                  value={antibot.challenge_difficulty}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      antibot_config: {
                        ...antibot,
                        challenge_difficulty: Number(e.target.value),
                      },
                    })
                  }
                  className="pb-input text-sm"
                >
                  <option value={1}>Ringan (Tingkat 1 — sangat cepat)</option>
                  <option value={2}>Standar (Tingkat 2 — Rekomendasi)</option>
                  <option value={3}>Ketat (Tingkat 3 — lebih kuat)</option>
                  <option value={4}>Maksimal (Tingkat 4 — ~1 detik di HP)</option>
                </select>
              </div>
            </div>

            {envStatus?.turnstileEnvConfigured ? (
              <p className="text-xs font-semibold" style={{ color: "var(--pb-success)" }}>
                Kunci Cloudflare Turnstile juga terdeteksi dari environment server (.env).
              </p>
            ) : null}

            {antibotTestResult ? (
              <div
                className="rounded-lg border p-3.5 text-xs"
                style={{
                  backgroundColor: "var(--pb-success-bg)",
                  borderColor: "var(--pb-success)",
                  color: "var(--pb-success)",
                }}
              >
                <p className="font-bold">Hasil Uji Verifikasi Keamanan:</p>
                <p className="mt-1">Mesin Aktif: {antibotTestResult.activeEngine}</p>
                <p>
                  Verifikasi Tantangan Mandiri:{" "}
                  {antibotTestResult.builtinChallengeVerified ? "Lulus & Valid" : "Gagal"}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* Bottom Sticky Save Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
        style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}
      >
        <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
          Perubahan yang disimpan akan langsung berlaku di halaman Beli Tiket (`/pesan`), halaman QRIS, dan halaman E-Ticket pembeli.
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="pb-btn-primary text-sm"
        >
          {saving ? "Menyimpan Pengaturan…" : "Simpan Semua Pengaturan"}
        </button>
      </div>
    </div>
  );
}

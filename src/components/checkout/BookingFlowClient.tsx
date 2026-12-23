"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import {
  QuickPreviewModal,
  type PreviewShowItem,
} from "@/components/checkout/QuickPreviewModal";
import { OrnatePosterFrame } from "@/components/media/ThemeAwareMedia";
import {
  ColorfulBatikRibbon,
  CornerFiligree,
} from "@/components/nusantara/NusantaraOrnaments";
import { AlertTriGlyph, CheckSealGlyph, TicketGlyph } from "@/components/icons/StageIcons";
import { formatIdr } from "@/lib/format";
import type { BuyerCategory, PaymentConfig, PaymentMethod, RegionThemeKey } from "@/types/domain";

const REGION_CSS_VARS: Record<RegionThemeKey, { accent: string; soft: string }> = {
  soga: { accent: "var(--pb-soga)", soft: "var(--pb-soga-soft)" },
  songket: { accent: "var(--pb-songket)", soft: "var(--pb-songket-soft)" },
  megamendung: { accent: "var(--pb-indigo)", soft: "var(--pb-indigo-soft)" },
  zamrud: { accent: "var(--pb-zamrud)", soft: "var(--pb-zamrud-soft)" },
  lembayung: { accent: "var(--pb-lembayung)", soft: "var(--pb-lembayung-soft)" },
};

interface CatalogProduct {
  id: string;
  name: string;
  description: string;
  skuType: string;
  priceIdr: number;
  maxPerOrder: number;
  remainingQuota: number;
  totalCapacity: number;
  onsiteRemainingQuota: number;
  isSoldOut: boolean;
  isLowStock: boolean;
  sessions: Array<{ id: string; sessionName: string }>;
}

interface BookingFlowClientProps {
  shows: PreviewShowItem[];
  initialSupportedShowId: string | null;
}

const DRAFT_KEY = "penbas_checkout_draft_v1";
const DRAFT_TTL_MS = 30 * 60 * 1000;

interface CheckoutDraft {
  savedAt: number;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  buyerCategory: BuyerCategory;
  quantity: number;
  paymentMethod: PaymentMethod;
  supportedShowId: string;
}

export function BookingFlowClient({
  shows,
  initialSupportedShowId,
}: BookingFlowClientProps) {
  const router = useRouter();

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);

  // Quick preview modal & tab keyboard navigation
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [previewShow, setPreviewShow] = useState<PreviewShowItem | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Checkout state
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerCategory, setBuyerCategory] = useState<BuyerCategory>("SISWA");
  const [supportedShowId, setSupportedShowId] = useState<string>(initialSupportedShowId ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PG_AUTO");
  const [agreedRules, setAgreedRules] = useState(false);

  // Turnstile anti-bot state
  const [turnstileMode, setTurnstileMode] = useState<"cloudflare" | "local_hmac" | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [localVerified, setLocalVerified] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>("");
  const cfWidgetRef = useRef<HTMLDivElement>(null);

  // Validation & submit states
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [draftRestoredBanner, setDraftRestoredBanner] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const res = await fetch("/api/public/tickets", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setCatalogError(data.error ?? "Gagal memuat daftar tiket.");
      } else {
        setProducts(data.products ?? []);
        setPaymentConfig(data.paymentConfig ?? null);
        const firstAvailable =
          (data.products ?? []).find((p: CatalogProduct) => !p.isSoldOut) ??
          (data.products ?? [])[0];
        if (firstAvailable) {
          setSelectedProductId((prev) => prev || firstAvailable.id);
        }
        const cfg: PaymentConfig | null = data.paymentConfig ?? null;
        if (cfg) {
          if (cfg.pg_auto_enabled) setPaymentMethod("PG_AUTO");
          else if (cfg.manual_transfer_enabled) setPaymentMethod("MANUAL_TRANSFER");
          else if (cfg.pay_at_school_enabled) setPaymentMethod("PAY_AT_SCHOOL");
        }
      }
    } catch {
      setCatalogError("Koneksi terganggu saat memuat kuota tiket. Coba muat ulang.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadTurnstileChallenge = useCallback(async () => {
    try {
      const res = await fetch("/api/public/turnstile-challenge", { cache: "no-store" });
      const data = await res.json();
      if (data.mode === "cloudflare" && data.siteKey) {
        setTurnstileMode("cloudflare");
        setTurnstileSiteKey(data.siteKey);
      } else if (data.mode === "local_hmac" && data.token) {
        setTurnstileMode("local_hmac");
        setTurnstileToken(data.token);
      }
    } catch {
      // handled gracefully on submit
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadTurnstileChallenge();
  }, [loadCatalog, loadTurnstileChallenge]);

  // Mount official Cloudflare Turnstile widget only when configured
  useEffect(() => {
    if (turnstileMode !== "cloudflare" || !turnstileSiteKey || !cfWidgetRef.current) return;
    const win = window as unknown as {
      turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string };
    };
    const renderWidget = () => {
      if (win.turnstile && cfWidgetRef.current) {
        cfWidgetRef.current.innerHTML = "";
        win.turnstile.render(cfWidgetRef.current, {
          sitekey: turnstileSiteKey,
          callback: (token: string) => setTurnstileToken(token),
        });
      }
    };
    if (win.turnstile) {
      renderWidget();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = renderWidget;
    document.body.appendChild(script);
  }, [turnstileMode, turnstileSiteKey]);

  // Restore draft from localStorage (survives mobile RAM reloads during m-banking switch)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CheckoutDraft;
      if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      if (parsed.buyerName) setBuyerName(parsed.buyerName);
      if (parsed.buyerPhone) setBuyerPhone(parsed.buyerPhone);
      if (parsed.buyerEmail) setBuyerEmail(parsed.buyerEmail);
      if (parsed.buyerCategory) setBuyerCategory(parsed.buyerCategory);
      if (parsed.quantity >= 1 && parsed.quantity <= 5) setQuantity(parsed.quantity);
      if (!initialSupportedShowId && parsed.supportedShowId) {
        setSupportedShowId(parsed.supportedShowId);
      }
      if (parsed.buyerName || parsed.buyerPhone || parsed.buyerEmail) {
        setDraftRestoredBanner(true);
      }
    } catch {
      // ignore corrupted draft
    }
  }, [initialSupportedShowId]);

  // Auto-save draft to localStorage
  useEffect(() => {
    if (!buyerName && !buyerPhone && !buyerEmail) return;
    try {
      const draft: CheckoutDraft = {
        savedAt: Date.now(),
        buyerName,
        buyerPhone,
        buyerEmail,
        buyerCategory,
        quantity,
        paymentMethod,
        supportedShowId,
      };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota errors
    }
  }, [buyerName, buyerPhone, buyerEmail, buyerCategory, quantity, paymentMethod, supportedShowId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const allSoldOut = useMemo(
    () => products.length > 0 && products.every((p) => p.isSoldOut),
    [products]
  );

  const maxQtyForSelected = useMemo(() => {
    if (!selectedProduct) return 5;
    const cap =
      paymentMethod === "PAY_AT_SCHOOL"
        ? selectedProduct.onsiteRemainingQuota
        : selectedProduct.remainingQuota;
    return Math.max(1, Math.min(selectedProduct.maxPerOrder, cap));
  }, [selectedProduct, paymentMethod]);

  useEffect(() => {
    if (quantity > maxQtyForSelected) {
      setQuantity(maxQtyForSelected);
    }
  }, [quantity, maxQtyForSelected]);

  const pricing = useMemo(() => {
    if (!selectedProduct || !paymentConfig) {
      return { subtotal: 0, fee: 0, total: 0 };
    }
    const subtotal = selectedProduct.priceIdr * quantity;
    let fee = 0;
    if (paymentMethod === "PG_AUTO" && paymentConfig.mdr_mode === "BUYER_PAYS") {
      fee =
        Math.ceil((subtotal * paymentConfig.mdr_percent) / 100) +
        paymentConfig.mdr_fixed_idr;
    }
    return { subtotal, fee, total: subtotal + fee };
  }, [selectedProduct, paymentConfig, quantity, paymentMethod]);

  const onsiteAvailable = Boolean(
    paymentConfig?.pay_at_school_enabled &&
      selectedProduct &&
      selectedProduct.onsiteRemainingQuota >= quantity
  );

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (shows.length === 0) return;
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % shows.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + shows.length) % shows.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = shows.length - 1;
    else return;
    e.preventDefault();
    setActiveTabIdx(nextIdx);
    tabRefs.current[nextIdx]?.focus();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const errors: Record<string, string> = {};
    if (!selectedProduct || selectedProduct.isSoldOut) {
      errors.product = "Pilih kategori tiket yang masih tersedia.";
    }
    if (buyerName.trim().length < 3) {
      errors.buyerName = "Isi nama lengkap pemesan (minimal 3 karakter).";
    }
    const phoneDigits = buyerPhone.replace(/[^\d+]/g, "");
    if (!/^(\+?62|0)?8\d{7,12}$/.test(phoneDigits)) {
      errors.buyerPhone = "Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
      errors.buyerEmail = "Masukkan alamat email aktif yang valid.";
    }
    if (!agreedRules) {
      errors.agreedRules = "Centang persetujuan aturan tiket dan penukaran gelang.";
    }
    if (turnstileMode === "local_hmac" && !localVerified) {
      errors.turnstile = "Centang verifikasi anti-bot terlebih dahulu.";
    }
    if (!turnstileToken) {
      errors.turnstile = "Selesaikan verifikasi keamanan anti-bot terlebih dahulu.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstKey = Object.keys(errors)[0];
      const targetEl = document.getElementById(`field-${firstKey}`);
      targetEl?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketProductId: selectedProduct!.id,
          quantity,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerCategory,
          paymentMethod,
          supportedShowId: supportedShowId || null,
          agreedRules,
          turnstileToken,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? "Gagal memproses pemesanan tiket.");
        void loadCatalog();
        void loadTurnstileChallenge();
        return;
      }

      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }

      if (data.order?.paymentMethod === "PG_AUTO" && data.order?.pgPaymentUrl) {
        if (data.order.pgPaymentUrl.startsWith("http")) {
          window.location.href = data.order.pgPaymentUrl;
        } else {
          router.push(data.order.pgPaymentUrl);
        }
      } else {
        router.push(data.order.ticketUrl);
      }
    } catch {
      setSubmitError("Koneksi terganggu saat mengirim pesanan. Periksa internet Anda lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-10 pb-20">
      {/* 1. Strip Preview Cepat 5 Pementasan (ARIA Tablist + Modal Preview Cepat) */}
      <section aria-labelledby="quick-preview-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="quick-preview-heading"
              className="font-display text-2xl font-bold"
              style={{ color: "var(--pb-text)" }}
            >
              Intip 5 pementasan sebelum memesan
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
              Pilih salah satu kelas untuk melihat sinopsis singkat dan trailer tanpa meninggalkan halaman pemesanan.
            </p>
          </div>
          <Link
            href="/#etalase-pementasan"
            className="text-sm font-semibold underline underline-offset-4"
            style={{ color: "var(--pb-accent)" }}
          >
            Buka etalase penuh
          </Link>
        </div>

        <div
          role="tablist"
          aria-label="Preview cepat 5 pementasan kelas 11"
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          {shows.map((show, idx) => {
            const isSelected = activeTabIdx === idx;
            const regionVars = REGION_CSS_VARS[show.regionThemeKey] ?? REGION_CSS_VARS.soga;
            return (
              <div
                key={show.id}
                className="pb-poster-card flex flex-col justify-between overflow-hidden rounded border-2"
                style={{
                  backgroundColor: isSelected ? regionVars.soft : "var(--pb-surface)",
                  borderColor: isSelected ? regionVars.accent : "var(--pb-border-subtle)",
                }}
              >
                <div
                  aria-hidden="true"
                  className="h-1.5 w-full"
                  style={{ backgroundColor: regionVars.accent }}
                />
                <div className="flex flex-1 flex-col justify-between p-3">
                  <button
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    onClick={() => {
                      setActiveTabIdx(idx);
                      setPreviewShow(show);
                    }}
                    className="flex items-center gap-3 text-left"
                  >
                    <div className="w-12 shrink-0">
                      <OrnatePosterFrame
                        posterUrl={show.posterUrl}
                        alt={`Poster mini ${show.title}`}
                        regionThemeKey={show.regionThemeKey}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold" style={{ color: regionVars.accent }}>
                        {show.className}
                      </p>
                      <p className="line-clamp-2 font-display text-sm font-bold" style={{ color: "var(--pb-text)" }}>
                        {show.title}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabIdx(idx);
                      setPreviewShow(show);
                    }}
                    className="mt-3 min-h-[44px] w-full rounded border px-2 py-1.5 text-xs font-bold transition-colors"
                    style={{
                      borderColor: regionVars.accent,
                      color: regionVars.accent,
                      backgroundColor: "var(--pb-bg)",
                    }}
                  >
                    Lihat Sinopsis &amp; Trailer
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <QuickPreviewModal
        show={previewShow}
        onClose={() => setPreviewShow(null)}
        onSelectSupport={(id) => setSupportedShowId(id)}
      />

      {/* 2. Form Checkout + Ringkasan Real-Time */}
      {loadingCatalog ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded border p-8 text-center text-sm"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          Memuat ketersediaan kursi dan produk tiket secara real-time…
        </div>
      ) : catalogError ? (
        <div
          role="alert"
          className="rounded border p-6"
          style={{
            backgroundColor: "var(--pb-danger-bg)",
            borderColor: "var(--pb-danger)",
            color: "var(--pb-danger)",
          }}
        >
          <p className="font-semibold">{catalogError}</p>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="pb-btn-secondary mt-3 text-sm"
          >
            Muat Ulang Katalog Tiket
          </button>
        </div>
      ) : products.length === 0 ? (
        <div
          className="rounded border p-8 text-center"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
        >
          <h2 className="font-display text-2xl font-bold">Belum ada kategori tiket aktif</h2>
          <p className="mt-2 text-sm" style={{ color: "var(--pb-muted)" }}>
            Panitia sedang menyiapkan batch tiket berikutnya. Kembali beberapa saat lagi atau hubungi kontak panitia.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            {allSoldOut ? (
              <div
                role="status"
                className="rounded border-2 p-5"
                style={{
                  backgroundColor: "var(--pb-warning-bg)",
                  borderColor: "var(--pb-warning)",
                  color: "var(--pb-warning)",
                }}
              >
                <p className="font-display text-xl font-bold">Seluruh Kuota Tiket Saat Ini Habis Terjual</p>
                <p className="mt-1.5 text-sm" style={{ color: "var(--pb-text)" }}>
                  Apabila ada pesanan belum lunas yang dibatalkan panitia (Restock), kursi akan otomatis terbuka kembali di halaman ini. Sudah memesan sebelumnya?{" "}
                  <Link href="/lacak" className="font-bold underline" style={{ color: "var(--pb-accent)" }}>
                    Cek Status Booking Anda
                  </Link>
                  .
                </p>
              </div>
            ) : null}

            {draftRestoredBanner ? (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded border px-4 py-3 text-xs font-medium"
                style={{
                  backgroundColor: "var(--pb-info-bg)",
                  borderColor: "var(--pb-info)",
                  color: "var(--pb-info)",
                }}
              >
                <span>Isian formulir terakhir Anda dipulihkan otomatis dari penyimpanan browser agar tidak perlu mengetik ulang.</span>
                <button
                  type="button"
                  onClick={() => {
                    window.localStorage.removeItem(DRAFT_KEY);
                    setBuyerName("");
                    setBuyerPhone("");
                    setBuyerEmail("");
                    setDraftRestoredBanner(false);
                  }}
                  className="shrink-0 underline font-semibold"
                >
                  Hapus draft
                </button>
              </div>
            ) : null}

            {/* Step A: Pilih Produk & Jumlah */}
            <fieldset className="space-y-4">
              <legend className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                1. Pilih kategori tiket &amp; jumlah
              </legend>

              <div className="space-y-3" id="field-product" tabIndex={-1}>
                {products.map((product) => {
                  const selected = product.id === selectedProductId;
                  return (
                    <label
                      key={product.id}
                      className="flex flex-col gap-2 rounded border p-4 sm:flex-row sm:items-center sm:justify-between"
                      style={{
                        backgroundColor: selected ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor: selected ? "var(--pb-accent)" : "var(--pb-border)",
                        opacity: product.isSoldOut ? 0.65 : 1,
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="ticketProductId"
                          value={product.id}
                          checked={selected}
                          disabled={product.isSoldOut}
                          onChange={() => setSelectedProductId(product.id)}
                          className="mt-1 h-5 w-5"
                        />
                        <div>
                          <span className="block font-semibold" style={{ color: "var(--pb-text)" }}>
                            {product.name}
                          </span>
                          {product.description ? (
                            <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                              {product.description}
                            </span>
                          ) : null}
                          <span className="mt-1.5 inline-block text-xs font-semibold" style={{
                            color: product.isSoldOut
                              ? "var(--pb-danger)"
                              : product.isLowStock
                                ? "var(--pb-warning)"
                                : "var(--pb-success)",
                          }}>
                            {product.isSoldOut
                              ? "Tiket Habis (Sold Out)"
                              : product.isLowStock
                                ? `Sisa Sedikit: ${product.remainingQuota} kursi tersisa`
                                : `Kuota Tersedia: ${product.remainingQuota} kursi tersisa`}
                          </span>
                        </div>
                      </div>
                      <div className="pl-8 sm:pl-0 sm:text-right">
                        <span className="font-display text-xl font-bold tabular-nums" style={{ color: "var(--pb-text)" }}>
                          {formatIdr(product.priceIdr)}
                        </span>
                        <span className="block text-xs" style={{ color: "var(--pb-muted)" }}>
                          per tiket
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>

              {selectedProduct && !selectedProduct.isSoldOut ? (
                <div
                  className="flex flex-wrap items-center justify-between gap-4 rounded border p-4"
                  style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-surface)" }}
                >
                  <div>
                    <p className="text-sm font-semibold" style={{ color: "var(--pb-text)" }}>
                      Jumlah Tiket (Maksimal {maxQtyForSelected} per pesanan)
                    </p>
                    <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                      Seluruh tiket dalam satu kode booking wajib ditukar gelang sekaligus di loket Hari-H.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Kurangi jumlah tiket"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="inline-flex h-11 w-11 items-center justify-center rounded border text-lg font-bold"
                      style={{ borderColor: "var(--pb-border)", color: "var(--pb-text)" }}
                    >
                      −
                    </button>
                    <div className="min-w-[2.5rem] overflow-hidden text-center" aria-live="polite">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <m.span
                          key={quantity}
                          initial={{ y: -12, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          exit={{ y: 12, opacity: 0 }}
                          transition={{ duration: 0.16, ease: "easeOut" }}
                          className="block font-display text-2xl font-bold tabular-nums"
                        >
                          {quantity}
                        </m.span>
                      </AnimatePresence>
                    </div>
                    <button
                      type="button"
                      aria-label="Tambah jumlah tiket"
                      disabled={quantity >= maxQtyForSelected}
                      onClick={() => setQuantity((q) => Math.min(maxQtyForSelected, q + 1))}
                      className="inline-flex h-11 w-11 items-center justify-center rounded border text-lg font-bold"
                      style={{ borderColor: "var(--pb-border)", color: "var(--pb-text)" }}
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : null}
            </fieldset>

            {/* Step B: Data Pemesan (Guest Checkout) */}
            <fieldset className="space-y-4 border-t pt-6" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <legend className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                2. Data pemesan (tanpa membuat akun)
              </legend>

              <div>
                <label htmlFor="field-buyerName" className="mb-1.5 block text-sm font-semibold">
                  Nama Lengkap Pemesan (Terkunci untuk Loket)
                </label>
                <input
                  id="field-buyerName"
                  name="buyerName"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Tulis nama sesuai kartu pelajar atau KTP…"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.buyerName)}
                  aria-describedby={fieldErrors.buyerName ? "err-buyerName" : "hint-buyerName"}
                  className="pb-input"
                />
                <p id="hint-buyerName" className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  Nama tidak dapat diubah setelah pesanan dibuat dan akan dicocokkan saat penukaran gelang.
                </p>
                {fieldErrors.buyerName ? (
                  <p id="err-buyerName" role="alert" className="mt-1 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                    {fieldErrors.buyerName}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="field-buyerPhone" className="mb-1.5 block text-sm font-semibold">
                    Nomor WhatsApp Aktif
                  </label>
                  <input
                    id="field-buyerPhone"
                    name="buyerPhone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    spellCheck={false}
                    placeholder="0812xxxxxxxx…"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.buyerPhone)}
                    aria-describedby={fieldErrors.buyerPhone ? "err-buyerPhone" : "hint-buyerPhone"}
                    className="pb-input"
                  />
                  <p id="hint-buyerPhone" className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                    4 digit terakhir dipakai untuk verifikasi di halaman Cek Tiket.
                  </p>
                  {fieldErrors.buyerPhone ? (
                    <p id="err-buyerPhone" role="alert" className="mt-1 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                      {fieldErrors.buyerPhone}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="field-buyerEmail" className="mb-1.5 block text-sm font-semibold">
                    Alamat Email Aktif
                  </label>
                  <input
                    id="field-buyerEmail"
                    name="buyerEmail"
                    type="email"
                    required
                    autoComplete="email"
                    spellCheck={false}
                    placeholder="nama@contoh.id…"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.buyerEmail)}
                    aria-describedby={fieldErrors.buyerEmail ? "err-buyerEmail" : undefined}
                    className="pb-input"
                  />
                  {fieldErrors.buyerEmail ? (
                    <p id="err-buyerEmail" role="alert" className="mt-1 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                      {fieldErrors.buyerEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="field-buyerCategory" className="mb-1.5 block text-sm font-semibold">
                    Kategori Penonton
                  </label>
                  <select
                    id="field-buyerCategory"
                    name="buyerCategory"
                    value={buyerCategory}
                    onChange={(e) => setBuyerCategory(e.target.value as BuyerCategory)}
                    className="pb-input"
                  >
                    <option value="SISWA">Siswa</option>
                    <option value="GURU">Guru / Staf Sekolah</option>
                    <option value="ORTU">Orang Tua / Keluarga</option>
                    <option value="ALUMNI">Alumni</option>
                    <option value="UMUM">Penonton Umum</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="field-supportedShow" className="mb-1.5 block text-sm font-semibold">
                    Mendukung Pementasan Kelas (Opsional)
                  </label>
                  <select
                    id="field-supportedShow"
                    name="supportedShowId"
                    value={supportedShowId}
                    onChange={(e) => setSupportedShowId(e.target.value)}
                    className="pb-input"
                  >
                    <option value="">Tidak memilih kelas tertentu</option>
                    {shows.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.className} - {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </fieldset>

            {/* Step C: Pilih Metode Pembayaran */}
            {paymentConfig ? (
              <fieldset className="space-y-4 border-t pt-6" style={{ borderColor: "var(--pb-border-subtle)" }}>
                <legend className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                  3. Pilih metode pembayaran
                </legend>

                <div className="space-y-3">
                  {paymentConfig.pg_auto_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4"
                      style={{
                        backgroundColor: paymentMethod === "PG_AUTO" ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor: paymentMethod === "PG_AUTO" ? "var(--pb-accent)" : "var(--pb-border)",
                      }}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="PG_AUTO"
                        checked={paymentMethod === "PG_AUTO"}
                        onChange={() => setPaymentMethod("PG_AUTO")}
                        className="mt-1 h-5 w-5"
                      />
                      <div>
                        <span className="block font-semibold">
                          Otomatis (QRIS, Virtual Account, E-Wallet)
                        </span>
                        <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                          Verifikasi otomatis dalam hitungan detik.{" "}
                          {paymentConfig.mdr_mode === "BUYER_PAYS"
                            ? `Biaya layanan ${paymentConfig.mdr_percent}% + ${formatIdr(paymentConfig.mdr_fixed_idr)} ditampilkan transparan di rincian.`
                            : "Biaya layanan ditanggung panitia."}
                        </span>
                      </div>
                    </label>
                  ) : null}

                  {paymentConfig.manual_transfer_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4"
                      style={{
                        backgroundColor: paymentMethod === "MANUAL_TRANSFER" ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor: paymentMethod === "MANUAL_TRANSFER" ? "var(--pb-accent)" : "var(--pb-border)",
                      }}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="MANUAL_TRANSFER"
                        checked={paymentMethod === "MANUAL_TRANSFER"}
                        onChange={() => setPaymentMethod("MANUAL_TRANSFER")}
                        className="mt-1 h-5 w-5"
                      />
                      <div>
                        <span className="block font-semibold">
                          Transfer Bank Manual (Konfirmasi Super Admin)
                        </span>
                        <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                          Transfer ke {paymentConfig.bank_name} ({paymentConfig.bank_account_number} a.n.{" "}
                          {paymentConfig.bank_account_holder}), lalu unggah bukti transfer di halaman berikutnya.
                          {paymentConfig.unique_code_enabled
                            ? " Nominal menyertakan 3 digit kode unik untuk mempercepat pengecekan bendahara."
                            : ""}
                        </span>
                      </div>
                    </label>
                  ) : null}

                  {paymentConfig.pay_at_school_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4"
                      style={{
                        backgroundColor: paymentMethod === "PAY_AT_SCHOOL" ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor: paymentMethod === "PAY_AT_SCHOOL" ? "var(--pb-accent)" : "var(--pb-border)",
                        opacity: onsiteAvailable ? 1 : 0.6,
                      }}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="PAY_AT_SCHOOL"
                        disabled={!onsiteAvailable}
                        checked={paymentMethod === "PAY_AT_SCHOOL"}
                        onChange={() => setPaymentMethod("PAY_AT_SCHOOL")}
                        className="mt-1 h-5 w-5"
                      />
                      <div>
                        <span className="block font-semibold">
                          Pesan Sekarang, Bayar di Sekolah
                        </span>
                        <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                          {onsiteAvailable
                            ? `${paymentConfig.pay_at_school_info} Maksimal 1 pesanan belum lunas per nomor WA.`
                            : "Kuota khusus jalur Bayar di Sekolah sedang penuh. Gunakan pembayaran otomatis atau transfer manual."}
                        </span>
                      </div>
                    </label>
                  ) : null}
                </div>
              </fieldset>
            ) : null}

            {/* Step D: Persetujuan & Anti-Bot Turnstile */}
            <div className="space-y-4 border-t pt-6" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <label
                htmlFor="field-agreedRules"
                className="flex items-start gap-3 rounded border p-4"
                style={{
                  backgroundColor: "var(--pb-surface)",
                  borderColor: fieldErrors.agreedRules ? "var(--pb-danger)" : "var(--pb-border-subtle)",
                }}
              >
                <input
                  id="field-agreedRules"
                  type="checkbox"
                  checked={agreedRules}
                  onChange={(e) => setAgreedRules(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0"
                />
                <span className="text-sm leading-relaxed" style={{ color: "var(--pb-text)" }}>
                  Saya memahami bahwa maksimal 5 tiket per transaksi, tiket bersifat{" "}
                  <strong>non-refundable</strong> dengan nama pemesan terkunci, dan penukaran gelang di loket Hari-H wajib dilakukan{" "}
                  <strong>sekaligus untuk seluruh tiket dalam 1 kode booking</strong>. Saya menyetujui{" "}
                  <Link href="/ketentuan" className="underline" style={{ color: "var(--pb-accent)" }}>
                    Syarat &amp; Ketentuan
                  </Link>{" "}
                  serta{" "}
                  <Link href="/privasi" className="underline" style={{ color: "var(--pb-accent)" }}>
                    Kebijakan Privasi
                  </Link>
                  .
                </span>
              </label>
              {fieldErrors.agreedRules ? (
                <p role="alert" className="text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                  {fieldErrors.agreedRules}
                </p>
              ) : null}

              {/* Cloudflare Turnstile / Local HMAC Anti-Bot Verification */}
              <div
                id="field-turnstile"
                tabIndex={-1}
                className="rounded border p-4"
                style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-surface)" }}
              >
                <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Proteksi Anti-Bot (Cloudflare Turnstile)
                </p>
                {turnstileMode === "cloudflare" ? (
                  <div ref={cfWidgetRef} className="mt-2" />
                ) : (
                  <label className="mt-2 flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={localVerified}
                      onChange={(e) => setLocalVerified(e.target.checked)}
                      className="h-5 w-5"
                    />
                    <span>
                      Saya bukan robot (Verifikasi lokal bertanda tangan HMAC aktif sampai kunci Cloudflare Turnstile dipasang)
                    </span>
                  </label>
                )}
                {fieldErrors.turnstile ? (
                  <p role="alert" className="mt-2 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                    {fieldErrors.turnstile}
                  </p>
                ) : null}
              </div>

              {submitError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded border p-4 text-sm font-medium"
                  style={{
                    backgroundColor: "var(--pb-danger-bg)",
                    borderColor: "var(--pb-danger)",
                    color: "var(--pb-danger)",
                  }}
                >
                  <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting || !selectedProduct || selectedProduct.isSoldOut}
                className="pb-btn-primary w-full py-3.5 text-base"
              >
                <TicketGlyph className="h-5 w-5" />
                <span>
                  {submitting
                    ? "Memproses pesanan & mengunci kursi…"
                    : paymentMethod === "PG_AUTO"
                      ? `Lanjutkan ke Pembayaran (${formatIdr(pricing.total)})`
                      : paymentMethod === "MANUAL_TRANSFER"
                        ? `Buat Pesanan & Unggah Bukti (${formatIdr(pricing.total)})`
                        : `Kunci Kuota Bayar di Sekolah (${formatIdr(pricing.total)})`}
                </span>
              </button>
            </div>
          </div>

          {/* Sticky Order Summary with Nusantara Batik Framing */}
          <aside className="lg:col-span-5">
            <div
              className="pb-kawung-backdrop sticky top-24 overflow-hidden rounded-xl border-2"
              style={{
                backgroundColor: "var(--pb-surface)",
                borderColor: "var(--pb-gold)",
                boxShadow: "var(--pb-shadow-card)",
              }}
            >
              <ColorfulBatikRibbon />
              <div className="relative p-6">
                <CornerFiligree position="tr" color="var(--pb-accent)" className="h-8 w-8 opacity-65" />
                <CornerFiligree position="bl" color="var(--pb-accent)" className="h-8 w-8 opacity-45" />
                <h2 className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                  Ringkasan Pesanan
                </h2>
              {selectedProduct ? (
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt style={{ color: "var(--pb-muted)" }}>Kategori Tiket</dt>
                    <dd className="text-right font-semibold">{selectedProduct.name}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt style={{ color: "var(--pb-muted)" }}>Jumlah Tiket</dt>
                    <dd className="tabular-nums font-semibold">{quantity} tiket</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt style={{ color: "var(--pb-muted)" }}>Subtotal</dt>
                    <dd className="tabular-nums font-semibold">{formatIdr(pricing.subtotal)}</dd>
                  </div>
                  {pricing.fee > 0 ? (
                    <div className="flex justify-between gap-4">
                      <dt style={{ color: "var(--pb-muted)" }}>Biaya Layanan Payment Gateway</dt>
                      <dd className="tabular-nums font-semibold">{formatIdr(pricing.fee)}</dd>
                    </div>
                  ) : null}
                  {paymentMethod === "MANUAL_TRANSFER" && paymentConfig?.unique_code_enabled ? (
                    <div className="flex justify-between gap-4">
                      <dt style={{ color: "var(--pb-muted)" }}>Kode Unik 3 Digit</dt>
                      <dd className="text-xs font-medium" style={{ color: "var(--pb-accent)" }}>
                        Ditambahkan saat pesanan dibuat
                      </dd>
                    </div>
                  ) : null}
                  <div
                    className="flex items-baseline justify-between border-t pt-4"
                    style={{ borderColor: "var(--pb-border-subtle)" }}
                  >
                    <dt className="font-bold" style={{ color: "var(--pb-text)" }}>
                      Perkiraan Total
                    </dt>
                    <dd className="font-display text-2xl font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
                      {formatIdr(pricing.total)}
                    </dd>
                  </div>
                </dl>
              ) : null}

              <div
                className="mt-6 space-y-2 border-t pt-4 text-xs leading-relaxed"
                style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}
              >
                <p className="flex items-start gap-2">
                  <CheckSealGlyph className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Stok dipotong secara atomik lintas ketiga metode bayar untuk mencegah overselling.</span>
                </p>
                <p className="flex items-start gap-2">
                  <CheckSealGlyph className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>E-Ticket dapat langsung diunduh dalam format PNG/PDF di ponsel tanpa bergantung pada email.</span>
                </p>
              </div>
              </div>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

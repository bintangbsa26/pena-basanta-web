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
import { resolveManualContactsForShows } from "@/lib/services/payment-config";
import type { PaymentConfig, PaymentMethod, RegionThemeKey } from "@/types/domain";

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
  sessions: Array<{ id: string; showId?: string | null; sessionName: string }>;
}

interface PowChallengeData {
  mode: "pow_challenge";
  nonce: string;
  issuedAt: number;
  difficulty: number;
  signature: string;
}

interface BookingFlowClientProps {
  shows: PreviewShowItem[];
  initialSelectedShowId?: string | null;
}

const DRAFT_KEY = "penbas_checkout_draft_v3";
const DRAFT_TTL_MS = 30 * 60 * 1000;

interface CheckoutDraft {
  savedAt: number;
  selectedShowId: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  quantity: number;
  paymentMethod: PaymentMethod;
}

async function solveBrowserPowChallenge(challenge: PowChallengeData): Promise<string> {
  const prefix = "0".repeat(Math.max(1, Math.min(4, challenge.difficulty)));
  const encoder = new TextEncoder();

  for (let counter = 0; counter < 500_000; counter++) {
    const raw = encoder.encode(`${challenge.nonce}:${challenge.issuedAt}:${counter}`);
    const digest = await crypto.subtle.digest("SHA-256", raw);
    const bytes = new Uint8Array(digest);
    let hex = "";
    for (let i = 0; i < Math.ceil(prefix.length / 2) + 1; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    if (hex.startsWith(prefix)) {
      return `pow.${challenge.nonce}.${challenge.issuedAt}.${challenge.difficulty}.${counter}.${challenge.signature}`;
    }
    if (counter % 250 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  throw new Error("Verifikasi keamanan tidak selesai. Coba ulangi.");
}

export function BookingFlowClient({
  shows,
  initialSelectedShowId = null,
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

  // Checkout state (drama selection + guest buyer info, no Kategori Penonton)
  const [selectedShowId, setSelectedShowId] = useState<string>(
    initialSelectedShowId ?? shows[0]?.id ?? ""
  );
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PG_AUTO");
  const [agreedRules, setAgreedRules] = useState(false);
  const [websiteTrap, setWebsiteTrap] = useState("");

  // Anti-bot verification state (Cloudflare Turnstile + automatic interactive PoW fallback)
  const [antibotMode, setAntibotMode] = useState<
    "cloudflare" | "pow_challenge" | "disabled" | null
  >(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>("");
  const [powChallenge, setPowChallenge] = useState<PowChallengeData | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [verifyingHuman, setVerifyingHuman] = useState(false);
  const [humanVerified, setHumanVerified] = useState(false);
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
          const pref = cfg.default_payment_method;
          if (pref === "MANUAL_TRANSFER" && cfg.manual_transfer_enabled) {
            setPaymentMethod("MANUAL_TRANSFER");
          } else if (pref === "PAY_AT_SCHOOL" && cfg.pay_at_school_enabled) {
            setPaymentMethod("PAY_AT_SCHOOL");
          } else if (cfg.pg_auto_enabled) {
            setPaymentMethod("PG_AUTO");
          } else if (cfg.manual_transfer_enabled) {
            setPaymentMethod("MANUAL_TRANSFER");
          } else if (cfg.pay_at_school_enabled) {
            setPaymentMethod("PAY_AT_SCHOOL");
          }
        }
      }
    } catch {
      setCatalogError("Koneksi terganggu saat memuat kuota tiket. Coba muat ulang.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadAntibotChallenge = useCallback(async () => {
    setHumanVerified(false);
    setTurnstileToken("");
    try {
      const res = await fetch("/api/public/turnstile-challenge", { cache: "no-store" });
      const data = await res.json();
      if (data.mode === "disabled") {
        setAntibotMode("disabled");
        setHumanVerified(true);
      } else if (data.mode === "cloudflare" && data.siteKey) {
        setAntibotMode("cloudflare");
        setTurnstileSiteKey(data.siteKey);
        if (data.fallbackChallenge) {
          setPowChallenge(data.fallbackChallenge);
        }
      } else if (data.mode === "pow_challenge" && data.challenge) {
        setAntibotMode("pow_challenge");
        setPowChallenge(data.challenge);
      }
    } catch {
      // handled gracefully on submit
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadAntibotChallenge();
  }, [loadCatalog, loadAntibotChallenge]);

  // Mount official Cloudflare Turnstile widget with automatic failover to built-in verification
  useEffect(() => {
    if (antibotMode !== "cloudflare" || !turnstileSiteKey || !cfWidgetRef.current) return;
    let mounted = true;
    let widgetRendered = false;

    const win = window as unknown as {
      turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string };
    };

    const fallbackToBuiltin = () => {
      if (!mounted || widgetRendered) return;
      if (powChallenge) {
        setAntibotMode("pow_challenge");
      }
    };

    const renderWidget = () => {
      if (!mounted || !win.turnstile || !cfWidgetRef.current) return;
      widgetRendered = true;
      cfWidgetRef.current.innerHTML = "";
      win.turnstile.render(cfWidgetRef.current, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => {
          setTurnstileToken(token);
          setHumanVerified(true);
        },
        "error-callback": () => {
          if (powChallenge) setAntibotMode("pow_challenge");
        },
        "expired-callback": () => {
          setTurnstileToken("");
          setHumanVerified(false);
        },
      });
    };

    if (win.turnstile) {
      renderWidget();
      return () => {
        mounted = false;
      };
    }

    const timeoutId = window.setTimeout(fallbackToBuiltin, 5000);
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      window.clearTimeout(timeoutId);
      renderWidget();
    };
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      fallbackToBuiltin();
    };
    document.body.appendChild(script);

    return () => {
      mounted = false;
      window.clearTimeout(timeoutId);
    };
  }, [antibotMode, turnstileSiteKey, powChallenge]);

  // Restore draft from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CheckoutDraft;
      if (Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      if (!initialSelectedShowId && parsed.selectedShowId && shows.some((s) => s.id === parsed.selectedShowId)) {
        setSelectedShowId(parsed.selectedShowId);
      }
      if (parsed.buyerName) setBuyerName(parsed.buyerName);
      if (parsed.buyerPhone) setBuyerPhone(parsed.buyerPhone);
      if (parsed.buyerEmail) setBuyerEmail(parsed.buyerEmail);
      if (parsed.quantity >= 1 && parsed.quantity <= 5) setQuantity(parsed.quantity);
      if (parsed.buyerName || parsed.buyerPhone || parsed.buyerEmail) {
        setDraftRestoredBanner(true);
      }
    } catch {
      // ignore corrupted draft
    }
  }, [initialSelectedShowId, shows]);

  // Auto-save draft to localStorage
  useEffect(() => {
    if (!buyerName && !buyerPhone && !buyerEmail && !selectedShowId) return;
    try {
      const draft: CheckoutDraft = {
        savedAt: Date.now(),
        selectedShowId,
        buyerName,
        buyerPhone,
        buyerEmail,
        quantity,
        paymentMethod,
      };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota errors
    }
  }, [selectedShowId, buyerName, buyerPhone, buyerEmail, quantity, paymentMethod]);

  const selectedShow = useMemo(
    () => shows.find((s) => s.id === selectedShowId) ?? null,
    [shows, selectedShowId]
  );

  // If Admin configured SINGLE_SHOW products per drama, auto-match product when buyer picks a drama
  useEffect(() => {
    if (!selectedShowId || products.length === 0) return;
    const directMatch = products.find(
      (p) => !p.isSoldOut && p.sessions.some((s) => s.showId === selectedShowId)
    );
    if (directMatch) {
      setSelectedProductId(directMatch.id);
    }
  }, [selectedShowId, products]);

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

  const activeBankAccounts = useMemo(() => {
    if (!paymentConfig) return [];
    const list = (paymentConfig.bank_accounts ?? []).filter((b) => b.is_active);
    if (list.length > 0) return list;
    return [
      {
        id: "primary",
        bank_name: paymentConfig.bank_name,
        account_number: paymentConfig.bank_account_number,
        account_holder: paymentConfig.bank_account_holder,
        is_active: true,
      },
    ];
  }, [paymentConfig]);

  const matchedClassContacts = useMemo(() => {
    if (!paymentConfig) return [];
    const targetShowIds = selectedShowId
      ? [selectedShowId]
      : (selectedProduct?.sessions ?? [])
          .map((s) => s.showId)
          .filter((id): id is string => Boolean(id));
    return resolveManualContactsForShows(
      paymentConfig,
      targetShowIds,
      shows.map((s) => ({ id: s.id, className: s.className, title: s.title }))
    );
  }, [paymentConfig, selectedShowId, selectedProduct, shows]);

  async function handleInteractiveHumanVerify() {
    if (verifyingHuman || humanVerified) return;
    setVerifyingHuman(true);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.turnstile;
      return next;
    });
    try {
      let challenge = powChallenge;
      if (!challenge) {
        const res = await fetch("/api/public/turnstile-challenge", { cache: "no-store" });
        const data = await res.json();
        challenge = data.challenge ?? data.fallbackChallenge ?? null;
        if (challenge) setPowChallenge(challenge);
      }
      if (!challenge) {
        throw new Error("Tantangan keamanan belum siap. Muat ulang halaman lalu coba lagi.");
      }
      const token = await solveBrowserPowChallenge(challenge);
      setTurnstileToken(token);
      setHumanVerified(true);
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        turnstile:
          err instanceof Error ? err.message : "Verifikasi keamanan gagal. Silakan coba lagi.",
      }));
    } finally {
      setVerifyingHuman(false);
    }
  }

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
    if (shows.length > 0 && !selectedShowId) {
      errors.drama = "Pilih pementasan drama yang ingin Anda pesan.";
    }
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
    if (antibotMode !== "disabled" && (!humanVerified || !turnstileToken)) {
      errors.turnstile = "Selesaikan verifikasi keamanan terlebih dahulu.";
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
          selectedShowId: selectedShowId || null,
          quantity,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          buyerEmail: buyerEmail.trim(),
          paymentMethod,
          agreedRules,
          turnstileToken,
          websiteTrap,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? "Gagal memproses pemesanan tiket.");
        void loadCatalog();
        void loadAntibotChallenge();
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
      {/* 1. Strip Preview Cepat 5 Pementasan */}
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
        showTicketCta={false}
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
          {/* Hidden anti-bot honeypot field */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="pb-website-field">Website</label>
            <input
              id="pb-website-field"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={websiteTrap}
              onChange={(e) => setWebsiteTrap(e.target.value)}
            />
          </div>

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
                  Apabila ada pesanan belum lunas yang dibatalkan panitia, kursi akan otomatis terbuka kembali di halaman ini. Sudah memesan sebelumnya?{" "}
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
                <span>Isian formulir terakhir Anda dipulihkan otomatis agar tidak perlu mengetik ulang.</span>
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

            {/* Step A: Pilih Pementasan Drama, Kategori Tiket & Jumlah */}
            <fieldset className="space-y-5">
              <legend className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                1. Pilih pementasan drama, tiket &amp; jumlah
              </legend>

              {/* Drama Picker */}
              {shows.length > 0 ? (
                <div className="space-y-2.5" id="field-drama" tabIndex={-1}>
                  <p className="text-sm font-semibold" style={{ color: "var(--pb-text)" }}>
                    Pilih Drama yang Ingin Ditonton
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {shows.map((show) => {
                      const isChosen = show.id === selectedShowId;
                      const regionVars = REGION_CSS_VARS[show.regionThemeKey] ?? REGION_CSS_VARS.soga;
                      return (
                        <label
                          key={show.id}
                          className="flex items-start gap-3 rounded-lg border-2 p-3.5 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: isChosen ? regionVars.soft : "var(--pb-bg)",
                            borderColor: isChosen ? regionVars.accent : "var(--pb-border-subtle)",
                          }}
                        >
                          <input
                            type="radio"
                            name="selectedShowId"
                            value={show.id}
                            checked={isChosen}
                            onChange={() => setSelectedShowId(show.id)}
                            className="mt-1 h-5 w-5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <span
                              className="block text-xs font-bold truncate"
                              style={{ color: regionVars.accent }}
                            >
                              {show.className}
                            </span>
                            <span
                              className="mt-0.5 block font-display text-base font-bold leading-snug"
                              style={{ color: "var(--pb-text)" }}
                            >
                              {show.title}
                            </span>
                            <span
                              className="mt-1 block text-xs truncate"
                              style={{ color: "var(--pb-muted)" }}
                            >
                              {show.scheduleLabel}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  {fieldErrors.drama ? (
                    <p role="alert" className="text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                      {fieldErrors.drama}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-3" id="field-product" tabIndex={-1}>
                <p className="text-sm font-semibold" style={{ color: "var(--pb-text)" }}>
                  Kategori Tiket
                </p>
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
                          <span
                            className="mt-1.5 inline-block text-xs font-semibold"
                            style={{
                              color: product.isSoldOut
                                ? "var(--pb-danger)"
                                : product.isLowStock
                                  ? "var(--pb-warning)"
                                  : "var(--pb-success)",
                            }}
                          >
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

            {/* Step B: Data Pemesan (Clean — Tanpa Kategori Penonton & Mendukung Pementasan) */}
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
            </fieldset>

            {/* Step C: Pilih Metode Pembayaran */}
            {paymentConfig ? (
              <fieldset className="space-y-4 border-t pt-6" style={{ borderColor: "var(--pb-border-subtle)" }}>
                <legend className="font-display text-2xl font-bold" style={{ color: "var(--pb-text)" }}>
                  3. Pilih metode pembayaran
                </legend>

                {paymentConfig.checkout_payment_note ? (
                  <div
                    className="rounded border px-4 py-3 text-xs leading-relaxed"
                    style={{
                      backgroundColor: "var(--pb-info-bg)",
                      borderColor: "var(--pb-info)",
                      color: "var(--pb-info)",
                    }}
                  >
                    {paymentConfig.checkout_payment_note}
                  </div>
                ) : null}

                <div className="space-y-3">
                  {paymentConfig.pg_auto_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4 cursor-pointer"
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
                          QRIS (Scan &amp; Konfirmasi via WhatsApp Narahubung Kelas)
                        </span>
                        <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                          Bayar cepat lewat QRIS (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay, dll.). Bila perlu konfirmasi bukti bayar, kirim langsung ke WhatsApp narahubung kelas sesuai drama pilihan Anda.{" "}
                          {paymentConfig.mdr_mode === "BUYER_PAYS" &&
                          (paymentConfig.mdr_percent > 0 || paymentConfig.mdr_fixed_idr > 0)
                            ? `Biaya layanan ${paymentConfig.mdr_percent}% + ${formatIdr(paymentConfig.mdr_fixed_idr)}.`
                            : "Tanpa biaya layanan tambahan."}
                        </span>
                      </div>
                    </label>
                  ) : null}

                  {paymentConfig.manual_transfer_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4 cursor-pointer"
                      style={{
                        backgroundColor:
                          paymentMethod === "MANUAL_TRANSFER" ? "var(--pb-surface)" : "var(--pb-bg)",
                        borderColor:
                          paymentMethod === "MANUAL_TRANSFER"
                            ? "var(--pb-accent)"
                            : "var(--pb-border)",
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
                          Transfer Bank Manual (Konfirmasi via WhatsApp Admin Kelas)
                        </span>
                        <span className="mt-0.5 block text-xs" style={{ color: "var(--pb-muted)" }}>
                          Transfer ke rekening resmi panitia (
                          {activeBankAccounts
                            .map((b) => `${b.bank_name} ${b.account_number}`)
                            .join(" / ")}
                          ), lalu kirim bukti transfer langsung ke WhatsApp narahubung kelas (tidak perlu unggah di website).
                          {paymentConfig.unique_code_enabled
                            ? " Nominal menyertakan 3 digit kode unik."
                            : ""}
                        </span>
                      </div>
                    </label>
                  ) : null}

                  {(paymentMethod === "PG_AUTO" || paymentMethod === "MANUAL_TRANSFER") &&
                  matchedClassContacts.length > 0 ? (
                    <div
                      className="rounded-lg border p-4 space-y-2.5"
                      style={{
                        backgroundColor: "var(--pb-surface)",
                        borderColor: "var(--pb-accent)",
                      }}
                    >
                      <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                        Narahubung WhatsApp Konfirmasi{" "}
                        {selectedShow ? `untuk ${selectedShow.className}` : "Sesuai Kelas"}
                      </p>
                      <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        Konfirmasi pembayaran {paymentMethod === "PG_AUTO" ? "QRIS" : "Transfer Manual"} dilakukan langsung melalui WhatsApp narahubung kelas di bawah ini (tidak perlu unggah bukti di web):
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {matchedClassContacts.map((c) => {
                          const waDigits = c.whatsapp.replace(/\D/g, "");
                          const dramaLabel = selectedShow
                            ? `${selectedShow.className} - ${selectedShow.title}`
                            : "Pena Basanta";
                          const waMsg = encodeURIComponent(
                            `Halo ${c.name}, saya ingin bertanya / konfirmasi pembayaran ${paymentMethod === "PG_AUTO" ? "QRIS" : "Transfer Manual"} untuk tiket drama ${dramaLabel} atas nama ${buyerName || "(calon pemesan)"}.`
                          );
                          return (
                            <div
                              key={c.id}
                              className="rounded border p-3 text-xs space-y-1.5"
                              style={{
                                borderColor: "var(--pb-border-subtle)",
                                backgroundColor: "var(--pb-bg)",
                              }}
                            >
                              <p className="font-bold" style={{ color: "var(--pb-text)" }}>
                                {c.name}
                              </p>
                              {c.assignedClassNames.length > 0 ? (
                                <p style={{ color: "var(--pb-muted)" }}>
                                  Menangani: <strong>{c.assignedClassNames.join(", ")}</strong>
                                </p>
                              ) : null}
                              {c.note ? (
                                <p style={{ color: "var(--pb-muted)" }}>{c.note}</p>
                              ) : null}
                              {waDigits ? (
                                <a
                                  href={`https://wa.me/${waDigits}?text=${waMsg}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 pt-1 font-bold underline"
                                  style={{ color: "var(--pb-accent)" }}
                                >
                                  Hubungi Narahubung via WhatsApp
                                </a>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {paymentConfig.pay_at_school_enabled ? (
                    <label
                      className="flex items-start gap-3 rounded border p-4 cursor-pointer"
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
                            ? `${paymentConfig.pay_at_school_info} Maksimal ${paymentConfig.onsite_max_unpaid_per_wa ?? 1} pesanan belum lunas per nomor WA.`
                            : "Kuota khusus jalur Bayar di Sekolah sedang penuh. Gunakan pembayaran QRIS atau transfer manual."}
                        </span>
                      </div>
                    </label>
                  ) : null}
                </div>
              </fieldset>
            ) : null}

            {/* Step D: Persetujuan & Verifikasi Keamanan */}
            <div className="space-y-4 border-t pt-6" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <label
                htmlFor="field-agreedRules"
                className="flex items-start gap-3 rounded border p-4 cursor-pointer"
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

              {/* Clean Working Anti-Bot Verification */}
              {antibotMode !== "disabled" ? (
                <div
                  id="field-turnstile"
                  tabIndex={-1}
                  className="rounded-lg border p-4"
                  style={{
                    borderColor: fieldErrors.turnstile
                      ? "var(--pb-danger)"
                      : humanVerified
                        ? "var(--pb-success)"
                        : "var(--pb-border-subtle)",
                    backgroundColor: "var(--pb-surface)",
                  }}
                >
                  <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                    Verifikasi Keamanan
                  </p>
                  {antibotMode === "cloudflare" ? (
                    <div ref={cfWidgetRef} className="mt-2.5" />
                  ) : (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={verifyingHuman || humanVerified}
                        onClick={() => void handleInteractiveHumanVerify()}
                        className="flex min-h-[44px] items-center gap-3 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors"
                        style={{
                          backgroundColor: humanVerified
                            ? "var(--pb-success-bg)"
                            : "var(--pb-bg)",
                          borderColor: humanVerified
                            ? "var(--pb-success)"
                            : "var(--pb-border)",
                          color: humanVerified ? "var(--pb-success)" : "var(--pb-text)",
                        }}
                      >
                        {humanVerified ? (
                          <CheckSealGlyph className="h-5 w-5 shrink-0" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`inline-block h-5 w-5 shrink-0 rounded border-2 ${
                              verifyingHuman ? "animate-spin rounded-full border-t-transparent" : ""
                            }`}
                            style={{ borderColor: "var(--pb-accent)" }}
                          />
                        )}
                        <span>
                          {humanVerified
                            ? "Terverifikasi — Anda bukan robot"
                            : verifyingHuman
                              ? "Memverifikasi keamanan…"
                              : "Saya bukan robot"}
                        </span>
                      </button>
                      <span className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        {humanVerified
                          ? "Siap melanjutkan pemesanan"
                          : "Klik untuk verifikasi cepat"}
                      </span>
                    </div>
                  )}
                  {fieldErrors.turnstile ? (
                    <p role="alert" className="mt-2 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                      {fieldErrors.turnstile}
                    </p>
                  ) : null}
                </div>
              ) : null}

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
                      ? `Bayar dengan QRIS (${formatIdr(pricing.total)})`
                      : paymentMethod === "MANUAL_TRANSFER"
                        ? `Buat Pesanan & Konfirmasi via WA (${formatIdr(pricing.total)})`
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
                    {selectedShow ? (
                      <div className="flex justify-between gap-4">
                        <dt style={{ color: "var(--pb-muted)" }}>Pementasan Drama</dt>
                        <dd className="text-right font-bold">
                          {selectedShow.className} — {selectedShow.title}
                        </dd>
                      </div>
                    ) : null}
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
                        <dt style={{ color: "var(--pb-muted)" }}>Biaya Layanan</dt>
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
                    <span>Kuota kursi diperbarui secara langsung di semua metode pembayaran agar tidak terjadi pemesanan ganda.</span>
                  </p>
                  <p className="flex items-start gap-2">
                    <CheckSealGlyph className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>E-Ticket dapat langsung diunduh dalam format PNG/PDF di ponsel untuk akses cepat di lokasi acara.</span>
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

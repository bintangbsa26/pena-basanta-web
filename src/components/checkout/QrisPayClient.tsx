"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { ColorfulBatikRibbon, CornerFiligree } from "@/components/nusantara/NusantaraOrnaments";
import {
  AlertTriGlyph,
  CheckSealGlyph,
  ClockGlyph,
  DownloadGlyph,
} from "@/components/icons/StageIcons";
import { formatIdr } from "@/lib/format";
import type { ResolvedManualContact } from "@/lib/services/payment-config";

interface QrisPayClientProps {
  pgReference: string;
  accessToken: string;
  mode: "dynamic" | "static";
  bookingCode: string;
  buyerName: string;
  productName: string;
  selectedDramaLabel: string | null;
  quantity: number;
  totalIdr: number;
  status: string;
  expiresAtIso: string | null;
  dynamicQrisString: string | null;
  staticQrisImageUrl: string;
  merchantName: string;
  merchantCity: string;
  merchantNmid: string;
  qrisInstructions: string;
  allowManualSwitch: boolean;
  autoVerify: boolean;
  hasMayar: boolean;
  hasStaticFallback: boolean;
  hasDynamicFallback: boolean;
  manualTransferEnabled: boolean;
  classContacts: ResolvedManualContact[];
}

export function QrisPayClient({
  pgReference,
  accessToken,
  mode,
  bookingCode,
  buyerName,
  productName,
  selectedDramaLabel,
  quantity,
  totalIdr,
  status: initialStatus,
  expiresAtIso,
  dynamicQrisString,
  staticQrisImageUrl,
  merchantName,
  merchantCity,
  merchantNmid,
  qrisInstructions,
  allowManualSwitch,
  autoVerify,
  hasMayar,
  hasStaticFallback,
  hasDynamicFallback,
  manualTransferEnabled,
  classContacts,
}: QrisPayClientProps) {
  const router = useRouter();
  const [status, setStatus] = useState<string>(initialStatus);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [lastCheckedLabel, setLastCheckedLabel] = useState<string>("");
  const [qrisDataUrl, setQrisDataUrl] = useState<string>("");
  const [remainingText, setRemainingText] = useState<string>("");
  const [switching, setSwitching] = useState(false);
  const [switchErr, setSwitchErr] = useState<string | null>(null);

  const checkLiveStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const res = await fetch(
        `/api/bayar/qris/status?ref=${encodeURIComponent(pgReference)}&token=${encodeURIComponent(accessToken)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      setLastCheckedLabel(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
      if (data.status && data.status !== status) {
        setStatus(data.status);
        if (data.status === "PAID" || data.status === "REDEEMED") {
          window.setTimeout(() => {
            router.push(data.ticketUrl || `/tiket/${accessToken}`);
          }, 1200);
        }
      }
    } catch {
      // silent retry on next poll
    } finally {
      setCheckingStatus(false);
    }
  }, [pgReference, accessToken, status, router]);

  useEffect(() => {
    if (status !== "PENDING_PG") return;
    const intervalId = window.setInterval(() => {
      void checkLiveStatus();
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [status, checkLiveStatus]);

  useEffect(() => {
    if (mode === "dynamic" && dynamicQrisString) {
      QRCode.toDataURL(dynamicQrisString, {
        width: 340,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#16110D", light: "#FFFFFF" },
      })
        .then(setQrisDataUrl)
        .catch(() => setQrisDataUrl(""));
    }
  }, [mode, dynamicQrisString]);

  useEffect(() => {
    if (!expiresAtIso || status === "PAID" || status === "REDEEMED") return;
    const updateTimer = () => {
      const diff = new Date(expiresAtIso).getTime() - Date.now();
      if (diff <= 0) {
        setRemainingText("Batas waktu berakhir");
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemainingText(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [expiresAtIso, status]);

  function handleDownloadQris() {
    const src = mode === "dynamic" ? qrisDataUrl : staticQrisImageUrl;
    if (!src) return;
    const link = document.createElement("a");
    link.href = src;
    link.download = `QRIS-${bookingCode}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleSwitchProvider(
    target: "MAYAR" | "QRIS_DYNAMIC" | "QRIS_STATIC" | "MANUAL_TRANSFER"
  ) {
    setSwitching(true);
    setSwitchErr(null);
    try {
      const res = await fetch("/api/bayar/qris/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pgReference,
          accessToken,
          target,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSwitchErr(data.error ?? "Gagal berpindah metode pembayaran.");
        return;
      }
      if (data.redirectUrl) {
        if (data.redirectUrl.startsWith("http")) {
          window.location.href = data.redirectUrl;
        } else {
          router.push(data.redirectUrl);
        }
      }
    } catch {
      setSwitchErr("Koneksi terganggu saat berpindah metode. Coba ulangi.");
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header Status */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 border-b pb-5"
        style={{ borderColor: "var(--pb-border-subtle)" }}
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--pb-accent)" }}>
            Pembayaran QRIS {mode === "dynamic" ? "(Nominal Otomatis)" : "(QRIS Panitia)"}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold">
            Selesaikan Pembayaran Tiket
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
            Kode Booking <strong className="tabular-nums">{bookingCode}</strong> · {buyerName}
            {selectedDramaLabel ? ` · ${selectedDramaLabel}` : ""}
          </p>
        </div>
        {remainingText && status === "PENDING_PG" ? (
          <div
            className="flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-bold tabular-nums"
            style={{
              backgroundColor: "var(--pb-warning-bg)",
              borderColor: "var(--pb-warning)",
              color: "var(--pb-warning)",
            }}
          >
            <ClockGlyph className="h-5 w-5" />
            <span>Sisa waktu: {remainingText}</span>
          </div>
        ) : null}
      </div>

      {status === "PAID" || status === "REDEEMED" ? (
        <div
          role="status"
          className="rounded-xl border-2 p-6"
          style={{
            backgroundColor: "var(--pb-success-bg)",
            borderColor: "var(--pb-success)",
            color: "var(--pb-success)",
          }}
        >
          <div className="flex items-center gap-2.5 text-lg font-bold">
            <CheckSealGlyph className="h-6 w-6" />
            <span>Pembayaran Sudah Lunas!</span>
          </div>
          <p className="mt-2 text-sm" style={{ color: "var(--pb-text)" }}>
            E-Ticket Anda sudah aktif dan siap diunduh untuk penukaran gelang di loket Hari-H.
          </p>
          <Link href={`/tiket/${accessToken}`} className="pb-btn-primary mt-4 text-sm no-underline">
            Buka E-Ticket Anda
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Scannable QRIS Card */}
          <section
            className="pb-kawung-backdrop relative overflow-hidden rounded-xl border-2 lg:col-span-6"
            style={{
              backgroundColor: "var(--pb-surface)",
              borderColor: "var(--pb-gold)",
              boxShadow: "var(--pb-shadow-card)",
            }}
          >
            <ColorfulBatikRibbon />
            <div className="relative p-6 text-center">
              <CornerFiligree position="tr" color="var(--pb-accent)" className="h-8 w-8 opacity-60" />

              <div
                className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-bold"
                style={{
                  borderColor: "var(--pb-accent)",
                  color: "var(--pb-accent)",
                  backgroundColor: "var(--pb-bg)",
                }}
              >
                <span>QRIS — Standar Pembayaran Nasional</span>
              </div>

              <p className="mt-3 font-display text-xl font-bold" style={{ color: "var(--pb-text)" }}>
                {merchantName}
              </p>
              <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                {merchantCity}
                {merchantNmid ? ` · NMID: ${merchantNmid}` : ""}
              </p>

              {/* QR Image Box */}
              <div
                className="mx-auto mt-5 flex max-w-[300px] items-center justify-center rounded-xl border bg-white p-4 shadow-sm"
                style={{ borderColor: "var(--pb-border)" }}
              >
                {mode === "dynamic" ? (
                  qrisDataUrl ? (
                    <img
                      src={qrisDataUrl}
                      alt={`Kode QRIS untuk pembayaran ${bookingCode} sebesar ${formatIdr(totalIdr)}`}
                      width={268}
                      height={268}
                      className="h-auto w-full rounded"
                    />
                  ) : (
                    <div className="py-16 text-xs text-neutral-600">Menyiapkan kode QRIS…</div>
                  )
                ) : staticQrisImageUrl ? (
                  <img
                    src={staticQrisImageUrl}
                    alt={`Gambar QRIS ${merchantName}`}
                    className="max-h-[300px] w-auto rounded object-contain"
                  />
                ) : (
                  <div className="py-16 text-xs text-neutral-600">Gambar QRIS tidak tersedia.</div>
                )}
              </div>

              <div
                className="mt-5 rounded-lg border p-4"
                style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
              >
                {selectedDramaLabel ? (
                  <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                    {selectedDramaLabel}
                  </p>
                ) : null}
                <p className="mt-0.5 text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                  Total Pembayaran ({quantity} × {productName})
                </p>
                <p
                  className="mt-1 font-display text-3xl font-bold tabular-nums"
                  style={{ color: "var(--pb-accent)" }}
                >
                  {formatIdr(totalIdr)}
                </p>
                {mode === "static" ? (
                  <p className="mt-1 text-xs font-semibold" style={{ color: "var(--pb-warning)" }}>
                    Masukkan nominal tepat di atas saat memindai QRIS statis.
                  </p>
                ) : (
                  <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                    Nominal sudah terisi otomatis saat kode QRIS dipindai.
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadQris}
                  disabled={mode === "dynamic" ? !qrisDataUrl : !staticQrisImageUrl}
                  className="pb-btn-secondary text-sm"
                >
                  <DownloadGlyph className="h-4 w-4" />
                  <span>Simpan Gambar QRIS</span>
                </button>
                <Link
                  href={`/tiket/${accessToken}`}
                  className="pb-btn-secondary text-sm no-underline"
                >
                  Cek Status Pesanan
                </Link>
              </div>

              {qrisInstructions ? (
                <p className="mt-4 text-left text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                  {qrisInstructions}
                </p>
              ) : null}
            </div>
          </section>

          {/* Right: Class-Matched WhatsApp Confirmation + Live Auto-Check + Switch Fallback */}
          <aside className="space-y-6 lg:col-span-6">
            {/* Primary Card: Konfirmasi QRIS Langsung ke WhatsApp Narahubung Kelas (Tanpa Upload di Web) */}
            <div
              className="rounded-xl border-2 p-6 space-y-4"
              style={{
                backgroundColor: "var(--pb-surface)",
                borderColor: "var(--pb-accent)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 animate-pulse rounded-full"
                    style={{ backgroundColor: autoVerify ? "var(--pb-success)" : "var(--pb-accent)" }}
                  />
                  <h2 className="font-display text-xl font-bold">
                    Konfirmasi Pembayaran via WhatsApp
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={() => void checkLiveStatus()}
                  className="pb-btn-secondary text-xs"
                >
                  {checkingStatus ? "Mengecek…" : "Cek Status"}
                </button>
              </div>

              <p className="text-sm leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                {autoVerify
                  ? "Status pembayaran dicek otomatis setiap 5 detik. Jika sudah selesai membayar dan ingin konfirmasi langsung, kirim screenshot bukti bayar QRIS ke WhatsApp narahubung kelas di bawah ini (tidak perlu unggah di web)."
                  : "Setelah selesai memindai & membayar QRIS, tidak perlu mengunggah bukti di website. Langsung klik tombol di bawah untuk mengirim screenshot bukti bayar ke WhatsApp narahubung kelas terkait agar Admin segera mengaktifkan E-Ticket Anda."}
              </p>

              {lastCheckedLabel ? (
                <p className="text-xs tabular-nums" style={{ color: "var(--pb-muted)" }}>
                  Status halaman diperbarui otomatis pukul {lastCheckedLabel}
                </p>
              ) : null}

              {classContacts.length > 0 ? (
                <div className="space-y-3 pt-1">
                  {classContacts.map((c) => {
                    const waDigits = c.whatsapp.replace(/\D/g, "");
                    const dramaPart = selectedDramaLabel
                      ? `\nDrama: ${selectedDramaLabel}`
                      : "";
                    const msg = encodeURIComponent(
                      `Halo ${c.name}, saya ingin konfirmasi pembayaran QRIS untuk pesanan tiket Pena Basanta:\n` +
                        `Kode Booking: ${bookingCode}\n` +
                        `Nama Pemesan: ${buyerName}${dramaPart}\n` +
                        `Jumlah Tiket: ${quantity} tiket\n` +
                        `Total Bayar: ${formatIdr(totalIdr)}\n\n` +
                        `Berikut saya lampirkan bukti pembayaran QRIS-nya.`
                    );
                    return (
                      <div
                        key={c.id}
                        className="rounded-lg border p-4 space-y-2"
                        style={{
                          backgroundColor: "var(--pb-bg)",
                          borderColor: "var(--pb-border-subtle)",
                        }}
                      >
                        <div>
                          <p className="text-sm font-bold" style={{ color: "var(--pb-text)" }}>
                            {c.name}
                          </p>
                          <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                            {c.role_label}
                          </p>
                        </div>

                        {c.assignedClassNames.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {c.assignedClassNames.map((cls) => (
                              <span
                                key={cls}
                                className="rounded border px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  borderColor: "var(--pb-border-subtle)",
                                  backgroundColor: "var(--pb-surface)",
                                }}
                              >
                                {cls}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {c.note ? (
                          <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                            {c.note}
                          </p>
                        ) : null}

                        {waDigits ? (
                          <a
                            href={`https://wa.me/${waDigits}?text=${msg}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pb-btn-primary mt-1 w-full text-sm no-underline"
                          >
                            Konfirmasi &amp; Kirim Bukti QRIS via WhatsApp
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  Hubungi panitia dengan menyebutkan kode booking <strong>{bookingCode}</strong>.
                </p>
              )}
            </div>

            {/* Failover / Switch Payment Option Card */}
            {allowManualSwitch ? (
              <div
                className="rounded-xl border p-6"
                style={{
                  backgroundColor: "var(--pb-surface)",
                  borderColor: "var(--pb-border-subtle)",
                }}
              >
                <h2 className="font-display text-lg font-bold">
                  Kendala saat memindai QRIS? Pindah ke opsi lain
                </h2>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                  Jika kode QRIS ini tidak terbaca atau gagal di aplikasi pembayaran Anda, pindah langsung ke jalur cadangan tanpa perlu mengulang isi data pesanan.
                </p>

                {switchErr ? (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded border p-3 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--pb-danger-bg)",
                      borderColor: "var(--pb-danger)",
                      color: "var(--pb-danger)",
                    }}
                  >
                    <AlertTriGlyph className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{switchErr}</span>
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2.5">
                  {hasMayar ? (
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => void handleSwitchProvider("MAYAR")}
                      className="pb-btn-secondary text-xs"
                    >
                      Pindah ke Mayar QRIS Otomatis
                    </button>
                  ) : null}
                  {mode === "dynamic" && hasStaticFallback ? (
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => void handleSwitchProvider("QRIS_STATIC")}
                      className="pb-btn-secondary text-xs"
                    >
                      Pindah ke Gambar QRIS Statis
                    </button>
                  ) : null}
                  {mode === "static" && hasDynamicFallback ? (
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => void handleSwitchProvider("QRIS_DYNAMIC")}
                      className="pb-btn-secondary text-xs"
                    >
                      Pindah ke QRIS Dinamis Otomatis
                    </button>
                  ) : null}
                  {manualTransferEnabled ? (
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => void handleSwitchProvider("MANUAL_TRANSFER")}
                      className="pb-btn-secondary text-xs"
                    >
                      Pindah ke Transfer Bank Manual
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}

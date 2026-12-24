"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { m } from "motion/react";
import {
  ColorfulBatikRibbon,
  CornerFiligree,
} from "@/components/nusantara/NusantaraOrnaments";
import {
  downloadAkuHadirStoryPng,
  downloadEticketPdf,
  downloadEticketPng,
} from "@/lib/client/ticket-downloads";
import {
  AlertTriGlyph,
  CheckSealGlyph,
  ClockGlyph,
  DownloadGlyph,
} from "@/components/icons/StageIcons";
import {
  formatDateTimeId,
  formatIdr,
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
} from "@/lib/format";
import type { ResolvedManualContact } from "@/lib/services/payment-config";
import type { EventMeta, OrderStatus, PaymentConfig, RegionThemeKey } from "@/types/domain";

interface TicketViewClientProps {
  order: {
    id: string;
    bookingCode: string;
    accessToken: string;
    buyerName: string;
    quantity: number;
    subtotalIdr: number;
    feeIdr: number;
    uniqueCodeIdr: number;
    totalIdr: number;
    paymentMethod: string;
    status: OrderStatus;
    pgPaymentUrl: string | null;
    pgExpiresAt: string | null;
    cancellationReason: string | null;
    paidAt: string | null;
    redeemedAt: string | null;
    createdAt: string;
    entitlementSnapshot: {
      product_name: string;
      session_names: string[];
    };
  };
  selectedDrama: {
    className: string;
    title: string;
    posterUrl: string;
    regionThemeKey: RegionThemeKey;
  } | null;
  classContacts: ResolvedManualContact[];
  eventMeta: EventMeta;
  paymentConfig: PaymentConfig;
}

export function TicketViewClient({
  order,
  selectedDrama,
  classContacts,
  eventMeta,
  paymentConfig,
}: TicketViewClientProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  useEffect(() => {
    if (order.status === "PAID" || order.status === "REDEEMED" || order.status === "RESERVED_ONSITE") {
      QRCode.toDataURL(order.bookingCode, {
        width: 240,
        margin: 1,
        color: { dark: "#16110D", light: "#FAF6EE" },
      })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(""));
    }
  }, [order.bookingCode, order.status]);

  const stubAccent = "var(--pb-gold)";

  const activeBankAccounts =
    (paymentConfig.bank_accounts ?? []).filter((b) => b.is_active).length > 0
      ? (paymentConfig.bank_accounts ?? []).filter((b) => b.is_active)
      : [
          {
            id: "primary",
            bank_name: paymentConfig.bank_name,
            account_number: paymentConfig.bank_account_number,
            account_holder: paymentConfig.bank_account_holder,
            note: "",
            is_active: true,
          },
        ];

  const downloadPayload = {
    eventName: eventMeta.event_name,
    schoolName: eventMeta.school_name,
    eventDateLabel: eventMeta.event_date_label,
    venueName: eventMeta.venue_name,
    bookingCode: order.bookingCode,
    buyerName: order.buyerName,
    productName: selectedDrama
      ? `${selectedDrama.className} — ${selectedDrama.title}`
      : order.entitlementSnapshot.product_name,
    quantity: order.quantity,
    totalIdr: order.totalIdr,
    status: order.status,
    sessionNames: order.entitlementSnapshot.session_names,
    supportedClassName: selectedDrama?.className,
    supportedShowTitle: selectedDrama?.title,
    supportedShowPosterUrl: selectedDrama?.posterUrl,
    regionThemeKey: selectedDrama?.regionThemeKey,
  };

  async function runDownload(kind: "png" | "pdf" | "story") {
    setDownloadErr(null);
    setDownloading(kind);
    try {
      if (kind === "png") await downloadEticketPng(downloadPayload);
      else if (kind === "pdf") await downloadEticketPdf(downloadPayload);
      else await downloadAkuHadirStoryPng(downloadPayload);
    } catch (err) {
      setDownloadErr(err instanceof Error ? err.message : "Gagal membuat file unduhan.");
    } finally {
      setDownloading(null);
    }
  }

  const isSuccessStatus = order.status === "PAID" || order.status === "REDEEMED";
  const isDangerStatus =
    order.status === "CANCELLED" || order.status === "LATE_PAYMENT_NEEDS_REVIEW";

  const statusTone = isSuccessStatus
    ? { bg: "var(--pb-success-bg)", border: "var(--pb-success)", text: "var(--pb-success)" }
    : isDangerStatus
      ? { bg: "var(--pb-danger-bg)", border: "var(--pb-danger)", text: "var(--pb-danger)" }
      : { bg: "var(--pb-warning-bg)", border: "var(--pb-warning)", text: "var(--pb-warning)" };

  const waDigits = eventMeta.contact_wa.replace(/\D/g, "");
  const waHelpHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Halo panitia ${eventMeta.event_name}, saya butuh bantuan terkait pesanan ${order.bookingCode} atas nama ${order.buyerName}.`
      )}`
    : null;

  const isPendingConfirmation =
    order.status === "PENDING_MANUAL" || order.status === "PENDING_PG";

  const dramaLabel = selectedDrama ? `${selectedDrama.className} — ${selectedDrama.title}` : null;

  return (
    <div className="space-y-8 pb-16">
      {/* Status Banner */}
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        role="status"
        className="flex items-start gap-3 rounded-xl border-2 p-5"
        style={{
          backgroundColor: statusTone.bg,
          borderColor: statusTone.border,
          color: statusTone.text,
        }}
      >
        {isSuccessStatus ? (
          <CheckSealGlyph className="mt-0.5 h-6 w-6 shrink-0" />
        ) : isDangerStatus ? (
          <AlertTriGlyph className="mt-0.5 h-6 w-6 shrink-0" />
        ) : (
          <ClockGlyph className="mt-0.5 h-6 w-6 shrink-0" />
        )}
        <div>
          <p className="text-base font-bold">{formatOrderStatusLabel(order.status)}</p>
          {order.status === "PAID" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Simpan E-Ticket ke galeri HP Anda. Tunjukkan Kode Booking dan Nama Pemesan saat pengambilan tiket di loket untuk menukar{" "}
              <strong>{order.quantity} gelang sekaligus</strong>.
            </p>
          ) : order.status === "REDEEMED" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Seluruh {order.quantity} gelang sudah diserahkan pada {formatDateTimeId(order.redeemedAt)}.
            </p>
          ) : order.status === "RESERVED_ONSITE" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Kuota Anda sudah dikunci. {paymentConfig.pay_at_school_info} Total yang harus dibayar:{" "}
              <strong>{formatIdr(order.totalIdr)}</strong>.
            </p>
          ) : order.status === "PENDING_PG" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Selesaikan pembayaran QRIS, lalu konfirmasi bukti bayar langsung ke WhatsApp narahubung kelas di samping (tidak perlu unggah bukti di web).
            </p>
          ) : order.status === "PENDING_MANUAL" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Transfer sesuai nominal tepat termasuk kode unik (bila ada), lalu kirim bukti transfer langsung ke WhatsApp narahubung kelas di samping agar Admin segera mengonfirmasi pesanan Anda.
            </p>
          ) : order.status === "LATE_PAYMENT_NEEDS_REVIEW" ? (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Pembayaran masuk setelah batas waktu pesanan berakhir. Jangan khawatir, dana tercatat dan panitia akan meninjau ketersediaan kursi atau melakukan pengembalian manual.
            </p>
          ) : (
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Alasan: {order.cancellationReason || "Pesanan dibatalkan."}
            </p>
          )}
        </div>
      </m.div>

      {/* Main E-Ticket Playbill Stub Card */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section
          aria-labelledby="ticket-card-heading"
          className="pb-ticket-stub pb-kawung-backdrop relative overflow-hidden rounded-xl border-2 lg:col-span-7"
          style={{
            backgroundColor: "var(--pb-surface)",
            borderColor: stubAccent,
            boxShadow: "var(--pb-shadow-stage)",
          }}
        >
          <ColorfulBatikRibbon />
          <div className="relative p-6 sm:p-8">
            <CornerFiligree position="tr" color={stubAccent} className="h-9 w-9 opacity-65" />
            <CornerFiligree position="bl" color={stubAccent} className="h-9 w-9 opacity-50" />
            <div
              className="flex flex-wrap items-start justify-between gap-4 border-b pb-5"
              style={{ borderColor: "var(--pb-border-subtle)" }}
            >
              <div>
                <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Kode Booking Resmi
                </p>
                <h2
                  id="ticket-card-heading"
                  translate="no"
                  className="mt-1 font-display text-3xl font-bold tracking-wider tabular-nums sm:text-4xl"
                  style={{ color: "var(--pb-text)" }}
                >
                  {order.bookingCode}
                </h2>
              </div>
              <div
                className="rounded border px-4 py-2 text-center"
                style={{ borderColor: "var(--pb-accent)", backgroundColor: "var(--pb-bg)" }}
              >
                <span
                  className="block font-display text-2xl font-bold tabular-nums"
                  style={{ color: "var(--pb-accent)" }}
                >
                  {order.quantity}
                </span>
                <span className="text-xs font-semibold">GELANG</span>
              </div>
            </div>

            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              {selectedDrama ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                    Pementasan Drama Pilihan
                  </dt>
                  <dd className="mt-1 font-display text-lg font-bold">
                    {selectedDrama.className} — {selectedDrama.title}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Nama Pemesan (Terkunci)
                </dt>
                <dd className="mt-1 text-base font-bold">{order.buyerName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Kategori Tiket
                </dt>
                <dd className="mt-1 font-semibold">{order.entitlementSnapshot.product_name}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Metode Pembayaran
                </dt>
                <dd className="mt-1">{formatPaymentMethodLabel(order.paymentMethod)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Total Tagihan
                </dt>
                <dd className="mt-1 text-base font-bold tabular-nums">{formatIdr(order.totalIdr)}</dd>
                {order.uniqueCodeIdr > 0 ? (
                  <dd className="text-xs" style={{ color: "var(--pb-muted)" }}>
                    Termasuk kode unik {formatIdr(order.uniqueCodeIdr)}
                  </dd>
                ) : null}
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                  Sesi Pementasan Tercakup
                </dt>
                <dd className="mt-1">{order.entitlementSnapshot.session_names.join(", ")}</dd>
              </div>
            </dl>

            {/* Mandatory simultaneous wristband exchange reminder */}
            <div
              className="mt-6 rounded border p-4 text-xs leading-relaxed"
              style={{
                backgroundColor: "var(--pb-bg)",
                borderColor: "var(--pb-border-subtle)",
                color: "var(--pb-muted)",
              }}
            >
              <strong style={{ color: "var(--pb-text)" }}>Pengingat Loket Hari-H:</strong> Seluruh{" "}
              {order.quantity} gelang pada kode booking {order.bookingCode} wajib diambil sekaligus dalam satu waktu. Jangan bagikan tangkapan layar Kode Booking atau QR ini ke media sosial.
            </div>

            {/* Action buttons per status */}
            <div className="mt-6 flex flex-wrap gap-3">
              {order.status === "PENDING_PG" && order.pgPaymentUrl ? (
                <a href={order.pgPaymentUrl} className="pb-btn-primary text-sm no-underline">
                  {order.pgPaymentUrl.startsWith("/bayar/qris")
                    ? "Buka Kode QRIS Pembayaran"
                    : "Lanjutkan Pembayaran QRIS"}
                </a>
              ) : null}

              {order.status === "PAID" ||
              order.status === "REDEEMED" ||
              order.status === "RESERVED_ONSITE" ? (
                <>
                  <button
                    type="button"
                    disabled={Boolean(downloading)}
                    onClick={() => void runDownload("png")}
                    className="pb-btn-primary text-sm"
                  >
                    <DownloadGlyph className="h-4 w-4" />
                    <span>{downloading === "png" ? "Membuat PNG…" : "Unduh E-Ticket (PNG)"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloading)}
                    onClick={() => void runDownload("pdf")}
                    className="pb-btn-secondary text-sm"
                  >
                    <DownloadGlyph className="h-4 w-4" />
                    <span>{downloading === "pdf" ? "Membuat PDF…" : "Unduh E-Ticket (PDF)"}</span>
                  </button>
                </>
              ) : null}

              {order.status === "PAID" || order.status === "REDEEMED" ? (
                <button
                  type="button"
                  disabled={Boolean(downloading)}
                  onClick={() => void runDownload("story")}
                  className="pb-btn-secondary text-sm"
                >
                  <DownloadGlyph className="h-4 w-4" />
                  <span>
                    {downloading === "story"
                      ? "Merender Kartu 9:16…"
                      : 'Unduh Kartu "Aku Hadir" (IG Story 9:16)'}
                  </span>
                </button>
              ) : null}

              {order.status === "LATE_PAYMENT_NEEDS_REVIEW" && waHelpHref ? (
                <a
                  href={waHelpHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pb-btn-primary text-sm no-underline"
                >
                  Hubungi Panitia via WhatsApp
                </a>
              ) : null}

              {order.status === "CANCELLED" ? (
                <Link href="/pesan" className="pb-btn-primary text-sm no-underline">
                  Buat Pesanan Baru
                </Link>
              ) : null}
            </div>

            {downloadErr ? (
              <p role="alert" className="mt-3 text-xs font-semibold" style={{ color: "var(--pb-danger)" }}>
                {downloadErr}
              </p>
            ) : null}
          </div>
        </section>

        {/* Right column: QR shortcut OR Bank Details + Class-Matched WhatsApp Confirmation */}
        <aside className="space-y-6 lg:col-span-5">
          {qrDataUrl &&
          (order.status === "PAID" ||
            order.status === "REDEEMED" ||
            order.status === "RESERVED_ONSITE") ? (
            <div
              className="rounded border p-6 text-center"
              style={{
                backgroundColor: "var(--pb-surface)",
                borderColor: "var(--pb-border-subtle)",
              }}
            >
              <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
                QR Shortcut Loket Hari-H
              </p>
              <img
                src={qrDataUrl}
                alt={`Kode QR shortcut untuk ${order.bookingCode}`}
                width={200}
                height={200}
                className="mx-auto mt-3 h-48 w-48 rounded border bg-[#FAF6EE] p-2"
                style={{ borderColor: "var(--pb-border)" }}
              />
              <p className="mt-3 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                QR ini mengisi otomatis Kode Booking di perangkat petugas loket. Validasi utama tetap mencocokkan Kode Booking dan Nama Pemesan.
              </p>
            </div>
          ) : null}

          {order.paymentMethod === "MANUAL_TRANSFER" && order.status === "PENDING_MANUAL" ? (
            <div
              className="rounded border p-6 space-y-4"
              style={{
                backgroundColor: "var(--pb-surface)",
                borderColor: "var(--pb-border)",
              }}
            >
              <div>
                <h3 className="font-display text-xl font-bold">
                  Rekening Tujuan Transfer Manual
                </h3>
                {paymentConfig.manual_transfer_instructions ? (
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                    {paymentConfig.manual_transfer_instructions}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2.5">
                {activeBankAccounts.map((bank) => (
                  <dl
                    key={bank.id}
                    className="space-y-1.5 rounded border p-3.5 text-sm"
                    style={{
                      backgroundColor: "var(--pb-bg)",
                      borderColor: "var(--pb-border-subtle)",
                    }}
                  >
                    <div className="flex justify-between gap-2">
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        Bank Tujuan
                      </dt>
                      <dd className="font-semibold">{bank.bank_name}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        Nomor Rekening
                      </dt>
                      <dd className="font-bold tabular-nums">{bank.account_number}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        Atas Nama
                      </dt>
                      <dd className="font-semibold">{bank.account_holder}</dd>
                    </div>
                    {bank.note ? (
                      <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                        {bank.note}
                      </p>
                    ) : null}
                  </dl>
                ))}

                <div
                  className="rounded border p-3.5 text-center"
                  style={{
                    backgroundColor: "var(--pb-bg)",
                    borderColor: "var(--pb-accent)",
                  }}
                >
                  <p className="text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                    Nominal Tepat Transfer
                  </p>
                  <p
                    className="mt-0.5 font-display text-2xl font-bold tabular-nums"
                    style={{ color: "var(--pb-accent)" }}
                  >
                    {formatIdr(order.totalIdr)}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Class-Matched WhatsApp Confirmation Card for BOTH Manual Transfer AND QRIS */}
          {isPendingConfirmation && classContacts.length > 0 ? (
            <div
              className="rounded-xl border-2 p-6 space-y-4"
              style={{
                backgroundColor: "var(--pb-surface)",
                borderColor: "var(--pb-accent)",
              }}
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--pb-accent)" }}>
                  Konfirmasi via WhatsApp (Tanpa Unggah di Web)
                </p>
                <h3 className="mt-1 font-display text-xl font-bold">
                  Hubungi Narahubung {selectedDrama ? selectedDrama.className : "Kelas"}
                </h3>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--pb-muted)" }}>
                  Setelah selesai melakukan pembayaran{" "}
                  <strong>{order.paymentMethod === "PG_AUTO" ? "QRIS" : "Transfer Bank Manual"}</strong>, langsung kirim bukti pembayaran ke WhatsApp narahubung kelas di bawah agar Admin segera memverifikasi dan mengaktifkan E-Ticket Anda.
                </p>
              </div>

              <div className="space-y-3">
                {classContacts.map((contact) => {
                  const waNum = contact.whatsapp.replace(/\D/g, "");
                  const payLabel =
                    order.paymentMethod === "PG_AUTO" ? "QRIS" : "Transfer Bank Manual";
                  const msg = encodeURIComponent(
                    `Halo ${contact.name}, saya ingin konfirmasi pembayaran ${payLabel} untuk pesanan tiket ${eventMeta.event_name}:\n` +
                      `Kode Booking: ${order.bookingCode}\n` +
                      `Nama Pemesan: ${order.buyerName}` +
                      (dramaLabel ? `\nDrama: ${dramaLabel}` : "") +
                      `\nJumlah Tiket: ${order.quantity} tiket\n` +
                      `Total Bayar: ${formatIdr(order.totalIdr)}\n\n` +
                      `Berikut saya lampirkan bukti pembayarannya.`
                  );
                  return (
                    <div
                      key={contact.id}
                      className="rounded-lg border p-4 space-y-2"
                      style={{
                        backgroundColor: "var(--pb-bg)",
                        borderColor: "var(--pb-border-subtle)",
                      }}
                    >
                      <div>
                        <p className="text-sm font-bold" style={{ color: "var(--pb-text)" }}>
                          {contact.name}
                        </p>
                        <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                          {contact.role_label}
                        </p>
                      </div>

                      {contact.assignedClassNames.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {contact.assignedClassNames.map((cls) => (
                            <span
                              key={cls}
                              className="rounded border px-2 py-0.5 text-[11px] font-semibold"
                              style={{
                                borderColor: "var(--pb-border-subtle)",
                                backgroundColor: "var(--pb-surface)",
                                color: "var(--pb-text)",
                              }}
                            >
                              {cls}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {contact.note ? (
                        <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                          {contact.note}
                        </p>
                      ) : null}

                      {waNum ? (
                        <a
                          href={`https://wa.me/${waNum}?text=${msg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pb-btn-primary mt-1 w-full text-sm no-underline"
                        >
                          Konfirmasi &amp; Kirim Bukti via WhatsApp
                        </a>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

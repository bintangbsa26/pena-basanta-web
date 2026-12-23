"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ColorfulBatikRibbon, CornerFiligree } from "@/components/nusantara/NusantaraOrnaments";
import { formatIdr } from "@/lib/format";

interface SandboxPayClientProps {
  pgReference: string;
  accessToken: string;
  sig: string;
  bookingCode: string;
  buyerName: string;
  totalIdr: number;
  status: string;
}

export function SandboxPayClient({
  pgReference,
  accessToken,
  sig,
  bookingCode,
  buyerName,
  totalIdr,
  status,
}: SandboxPayClientProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function triggerOutcome(action: "PAID" | "EXPIRED") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bayar/simulasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pgReference, accessToken, sig, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memproses simulasi pembayaran.");
        return;
      }
      router.push(data.ticketUrl || `/tiket/${accessToken}`);
    } catch {
      setError("Koneksi terganggu. Coba ulangi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="pb-kawung-backdrop relative mx-auto max-w-xl overflow-hidden rounded-xl border-2"
      style={{
        backgroundColor: "var(--pb-surface)",
        borderColor: "var(--pb-gold)",
        boxShadow: "var(--pb-shadow-card)",
      }}
    >
      <ColorfulBatikRibbon />
      <div className="relative p-6 sm:p-8">
        <CornerFiligree position="tr" color="var(--pb-accent)" className="h-9 w-9 opacity-60" />
      <p className="text-xs font-semibold" style={{ color: "var(--pb-accent)" }}>
        Sandbox Payment Gateway (Mode Uji Coba Sebelum KYC Midtrans/Xendit Aktif)
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold">
        Pembayaran Otomatis QRIS / VA
      </h1>

      <dl
        className="mt-5 space-y-2.5 border-y py-4 text-sm"
        style={{ borderColor: "var(--pb-border-subtle)" }}
      >
        <div className="flex justify-between gap-4">
          <dt style={{ color: "var(--pb-muted)" }}>Kode Booking</dt>
          <dd className="font-bold tabular-nums">{bookingCode}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt style={{ color: "var(--pb-muted)" }}>Pemesan</dt>
          <dd className="font-semibold">{buyerName}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt style={{ color: "var(--pb-muted)" }}>Referensi Invoice</dt>
          <dd className="font-mono text-xs">{pgReference}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt style={{ color: "var(--pb-muted)" }}>Total Pembayaran</dt>
          <dd className="font-display text-xl font-bold tabular-nums" style={{ color: "var(--pb-accent)" }}>
            {formatIdr(totalIdr)}
          </dd>
        </div>
      </dl>

      {error ? (
        <p role="alert" className="mt-4 text-sm font-semibold" style={{ color: "var(--pb-danger)" }}>
          {error}
        </p>
      ) : null}

      {status === "PAID" || status === "REDEEMED" ? (
        <div className="mt-6">
          <p className="text-sm font-semibold" style={{ color: "var(--pb-success)" }}>
            Transaksi ini sudah lunas.
          </p>
          <Link href={`/tiket/${accessToken}`} className="pb-btn-primary mt-3 text-sm no-underline">
            Buka E-Ticket Anda
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void triggerOutcome("PAID")}
            className="pb-btn-primary w-full text-sm"
          >
            {busy ? "Memproses webhook lunas…" : "Simulasikan Pembayaran Berhasil (QRIS Lunas)"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void triggerOutcome("EXPIRED")}
            className="pb-btn-secondary w-full text-sm"
          >
            Simulasikan Invoice Kedaluwarsa (Batal &amp; Restock Otomatis)
          </button>
          <div className="pt-2 text-center">
            <Link
              href={`/tiket/${accessToken}`}
              className="text-xs underline underline-offset-4"
              style={{ color: "var(--pb-muted)" }}
            >
              Kembali ke halaman status pesanan
            </Link>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

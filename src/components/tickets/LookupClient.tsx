"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ColorfulBatikRibbon, CornerFiligree } from "@/components/nusantara/NusantaraOrnaments";
import { AlertTriGlyph, SearchGlyph } from "@/components/icons/StageIcons";

export function LookupClient() {
  const router = useRouter();
  const [bookingCode, setBookingCode] = useState("");
  const [verifier, setVerifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!bookingCode.trim() || !verifier.trim()) {
      setError("Masukkan Kode Booking dan 4 digit terakhir WhatsApp atau alamat email Anda.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/bookings/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingCode: bookingCode.trim().toUpperCase(),
          verifier: verifier.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Pesanan tidak ditemukan atau verifikasi tidak cocok.");
        return;
      }
      if (data.ticketUrl) {
        router.push(data.ticketUrl);
      }
    } catch {
      setError("Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="pb-kawung-backdrop max-w-xl overflow-hidden rounded-xl border-2"
      style={{
        backgroundColor: "var(--pb-surface)",
        borderColor: "var(--pb-gold)",
        boxShadow: "var(--pb-shadow-card)",
      }}
    >
      <ColorfulBatikRibbon />
      <form onSubmit={handleSubmit} noValidate className="relative space-y-5 p-6 sm:p-8">
      <CornerFiligree position="tr" color="var(--pb-accent)" className="h-9 w-9 opacity-55" />
      <CornerFiligree position="bl" color="var(--pb-accent)" className="h-9 w-9 opacity-45" />
      <div>
        <label htmlFor="lookup-code" className="mb-1.5 block text-sm font-semibold">
          Kode Booking
        </label>
        <input
          id="lookup-code"
          name="bookingCode"
          type="text"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Contoh: PB-8K4M-9X2Q…"
          value={bookingCode}
          onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
          className="pb-input uppercase tabular-nums"
        />
      </div>

      <div>
        <label htmlFor="lookup-verifier" className="mb-1.5 block text-sm font-semibold">
          4 Digit Terakhir Nomor WhatsApp atau Alamat Email
        </label>
        <input
          id="lookup-verifier"
          name="verifier"
          type="text"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="Contoh: 7890 atau nama@contoh.id…"
          value={verifier}
          onChange={(e) => setVerifier(e.target.value)}
          className="pb-input"
        />
        <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
          Digunakan untuk memastikan hanya pemesan asli yang dapat membuka detail tiket dan bukti pembayaran.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded border p-3.5 text-sm font-medium"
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

      <button type="submit" disabled={loading} className="pb-btn-primary w-full text-sm">
        <SearchGlyph className="h-4 w-4" />
        <span>{loading ? "Mencari pesanan…" : "Cek Status Booking"}</span>
      </button>
      </form>
    </div>
  );
}

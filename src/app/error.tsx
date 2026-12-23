"use client";

import React from "react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-bold" style={{ color: "var(--pb-danger)" }}>
        Gangguan Sistem
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold">
        Terjadi kendala saat memuat halaman
      </h1>
      <p className="mt-3 text-sm" style={{ color: "var(--pb-muted)" }}>
        Jangan khawatir, data pesanan Anda tetap aman. Muat ulang halaman ini atau coba lagi beberapa saat.
      </p>
      <button type="button" onClick={() => reset()} className="pb-btn-primary mt-6 text-sm">
        Muat Ulang Halaman
      </button>
    </main>
  );
}

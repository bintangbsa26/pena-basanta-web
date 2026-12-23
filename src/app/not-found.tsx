import React from "react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
        404 · Halaman Tidak Ditemukan
      </p>
      <h1 className="mt-2 font-display text-4xl font-bold">
        Halaman yang Anda cari tidak tersedia
      </h1>
      <p className="mt-3 text-sm" style={{ color: "var(--pb-muted)" }}>
        Periksa kembali tautan yang Anda buka, atau kembali ke Beranda Pena Basanta untuk melihat 5 pementasan dan memesan tiket.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="pb-btn-primary text-sm no-underline">
          Kembali ke Beranda
        </Link>
        <Link href="/lacak" className="pb-btn-secondary text-sm no-underline">
          Cek Tiket
        </Link>
      </div>
    </main>
  );
}

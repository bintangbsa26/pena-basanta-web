"use client";

import React, { useState } from "react";
import { AlertTriGlyph, LockGlyph } from "@/components/icons/StageIcons";

export function LoginClient() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk. Periksa email dan kata sandi Anda.");
        return;
      }
      const target = data.user?.role === "SUPER_ADMIN" ? "/admin" : "/loket";
      // Full document navigation guarantees the newly set HttpOnly cookie is sent and clears stale App Router cache
      window.location.assign(target);
    } catch {
      setError("Koneksi ke server gagal. Coba ulangi beberapa saat lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="pb-kawung-backdrop mx-auto max-w-md overflow-hidden rounded-xl border-2"
      style={{
        backgroundColor: "var(--pb-surface)",
        borderColor: "var(--pb-gold)",
        boxShadow: "var(--pb-shadow-card)",
      }}
    >
      <div className="pb-batik-spectrum-bar" aria-hidden="true" />
      <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6 sm:p-8">
      <div>
        <h1 className="font-display text-3xl font-bold">Portal Panitia &amp; Loket</h1>
        <p className="mt-1.5 text-sm" style={{ color: "var(--pb-muted)" }}>
          Masuk menggunakan akun pribadi Super Admin atau Petugas Loket. Setiap aksi tercatat pada Audit Log atas nama akun Anda.
        </p>
      </div>

      <div>
        <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold">
          Email Akun Panitia
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          spellCheck={false}
          placeholder="panitia@penabasanta.sch.id…"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="pb-input"
        />
      </div>

      <div>
        <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold">
          Kata Sandi
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Masukkan kata sandi pribadi…"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="pb-input"
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded border p-3 text-sm font-medium"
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
        <LockGlyph className="h-4 w-4" />
        <span>{loading ? "Memverifikasi kredensial…" : "Masuk ke Portal"}</span>
      </button>
      </form>
    </div>
  );
}

"use client";

import React, { useRef, useState } from "react";
import { AlertTriGlyph, CheckSealGlyph } from "@/components/icons/StageIcons";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^(\+?62|0)?8\d{7,12}$/;

export function TeaserReminderForm() {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; phone?: string }>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const nextErrors: { email?: string; phone?: string } = {};
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!EMAIL_RE.test(trimmedEmail)) {
      nextErrors.email = "Masukkan alamat email aktif yang valid (contoh: nama@contoh.id).";
    }
    if (trimmedPhone.length > 0) {
      const normalized = trimmedPhone.replace(/[^\d+]/g, "");
      if (!PHONE_RE.test(normalized)) {
        nextErrors.phone = "Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).";
      }
    }

    setFieldErrors(nextErrors);
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.phone) {
      phoneRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/teaser-subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, phone: trimmedPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mendaftar pengingat. Periksa isian Anda lalu coba lagi.");
      } else {
        setSuccessMsg(data.message ?? "Pendaftaran pengingat berhasil dicatat.");
        setEmail("");
        setPhone("");
        setFieldErrors({});
      }
    } catch {
      setError("Koneksi terganggu. Periksa jaringan Anda lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 max-w-xl space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label
            htmlFor="teaser-email"
            className="mb-1.5 block text-sm font-semibold"
            style={{ color: "var(--pb-text)" }}
          >
            Alamat Email (Wajib)
          </label>
          <input
            ref={emailRef}
            id="teaser-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            spellCheck={false}
            placeholder="nama@contoh.id…"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "teaser-email-error" : undefined}
            className="pb-input"
          />
          {fieldErrors.email ? (
            <p
              id="teaser-email-error"
              role="alert"
              className="mt-1.5 text-xs font-semibold"
              style={{ color: "var(--pb-danger)" }}
            >
              {fieldErrors.email}
            </p>
          ) : null}
        </div>
        <div className="min-w-0">
          <label
            htmlFor="teaser-phone"
            className="mb-1.5 block text-sm font-semibold"
            style={{ color: "var(--pb-text)" }}
          >
            Nomor WhatsApp (Opsional)
          </label>
          <input
            ref={phoneRef}
            id="teaser-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            spellCheck={false}
            placeholder="0812xxxxxxxx…"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (fieldErrors.phone) {
                setFieldErrors((prev) => ({ ...prev, phone: undefined }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={fieldErrors.phone ? "teaser-phone-error" : undefined}
            className="pb-input"
          />
          {fieldErrors.phone ? (
            <p
              id="teaser-phone-error"
              role="alert"
              className="mt-1.5 text-xs font-semibold"
              style={{ color: "var(--pb-danger)" }}
            >
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>
      </div>

      <div aria-live="polite">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded border px-3.5 py-2.5 text-sm font-medium"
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

        {successMsg ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded border px-3.5 py-3 text-sm font-medium"
            style={{
              backgroundColor: "var(--pb-success-bg)",
              borderColor: "var(--pb-success)",
              color: "var(--pb-success)",
            }}
          >
            <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        ) : null}
      </div>

      <button type="submit" disabled={submitting} aria-busy={submitting} className="pb-btn-primary">
        {submitting ? "Menyimpan pengingat…" : "Daftar Pengingat Rilis Tiket"}
      </button>
    </form>
  );
}

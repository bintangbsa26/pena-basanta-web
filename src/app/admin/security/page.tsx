"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriGlyph, CheckSealGlyph, LockGlyph } from "@/components/icons/StageIcons";
import { formatDateTimeId } from "@/lib/format";
import type { UserRole } from "@/types/domain";

interface StaffUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  metadataBefore: unknown;
  metadataAfter: unknown;
  createdAt: string;
}

interface SubscriberRow {
  id: string;
  email: string;
  phone: string | null;
  createdAt: string;
}

export default function AdminSecurityPage() {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create staff account form
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("LOKET_STAFF");

  // H+30 purge confirmation
  const [purgePhrase, setPurgePhrase] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, logsRes] = await Promise.all([
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch(`/api/admin/audit-logs?action=${encodeURIComponent(actionFilter)}`, {
          cache: "no-store",
        }),
      ]);
      const usersJson = await usersRes.json();
      const logsJson = await logsRes.json();
      if (!usersRes.ok) {
        setError(usersJson.error ?? "Gagal memuat daftar akun.");
      } else {
        setUsers(usersJson.users ?? []);
        setLogs(logsJson.logs ?? []);
        setSubscribers(logsJson.subscribers ?? []);
      }
    } catch {
      setError("Koneksi ke server terganggu.");
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal membuat akun panitia.");
      } else {
        setNotice(`Akun pribadi untuk ${data.user.fullName} berhasil dibuat.`);
        setFullName("");
        setEmail("");
        setPassword("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleUserActive(u: StaffUser) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, isActive: !u.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memperbarui status akun.");
      } else {
        setNotice(`Status akun ${u.fullName} kini ${!u.isActive ? "Aktif" : "Nonaktif (sesi dicabut)"}.`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleH30Purge(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/privacy/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmPhrase: purgePhrase.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menjalankan pembersihan data H+30.");
      } else {
        setNotice(data.message);
        setPurgePhrase("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading && users.length === 0) {
    return <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat panel akun panitia dan audit log…</p>;
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b pb-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <h1 className="font-display text-3xl font-bold">Akun Panitia, Audit Log &amp; Privasi H+30</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
          Setiap personel Super Admin dan Petugas Loket wajib memakai akun pribadi agar seluruh mutasi tercatat di Audit Log.
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}>
          <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-success-bg)", borderColor: "var(--pb-success)", color: "var(--pb-success)" }}>
          <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* 1. Personal Staff Accounts (2 Roles) */}
      <section className="rounded border p-6 space-y-5" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">1. Manajemen Akun Personal (2 Role)</h2>

        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-3.5"
              style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
            >
              <div>
                <p className="font-semibold">
                  {u.fullName}{" "}
                  <span className="ml-1 rounded border px-2 py-0.5 text-xs" style={{ borderColor: "var(--pb-border-subtle)" }}>
                    {u.role === "SUPER_ADMIN" ? "Super Admin" : "Petugas Loket"}
                  </span>
                </p>
                <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                  {u.email} · {u.isActive ? "Aktif" : "Nonaktif"}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleUserActive(u)}
                className="pb-btn-secondary text-xs"
              >
                {u.isActive ? "Nonaktifkan & Cabut Sesi" : "Aktifkan Kembali"}
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreateUser} className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
          <input
            aria-label="Nama lengkap personel baru"
            placeholder="Nama lengkap personel…"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="pb-input text-sm"
          />
          <input
            aria-label="Email login personel baru"
            type="email"
            placeholder="email@penabasanta.sch.id…"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="pb-input text-sm"
          />
          <input
            aria-label="Kata sandi awal (min 8 karakter)"
            type="password"
            placeholder="Kata sandi (min 8 karakter)…"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pb-input text-sm"
          />
          <select
            aria-label="Peran personel"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="pb-input text-sm"
          >
            <option value="LOKET_STAFF">Petugas Loket</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>
          <button type="submit" disabled={busy} className="pb-btn-primary text-xs">
            + Tambah Akun
          </button>
        </form>
      </section>

      {/* 2. H+30 PII & Private Proof Cleanup */}
      <form
        onSubmit={handleH30Purge}
        className="rounded border-2 p-6 space-y-4"
        style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)" }}
      >
        <div className="flex items-start gap-2.5" style={{ color: "var(--pb-danger)" }}>
          <LockGlyph className="mt-0.5 h-6 w-6 shrink-0" />
          <div>
            <h2 className="font-display text-2xl font-bold">2. Pembersihan Data Pribadi &amp; Bukti Transfer (H+30)</h2>
            <p className="mt-1 text-sm" style={{ color: "var(--pb-text)" }}>
              Menghapus permanen seluruh foto bukti transfer di penyimpanan privat dan menganonimkan kolom nomor WhatsApp serta email pada pesanan selesai/dibatalkan. Angka agregat penjualan dan kehadiran tetap utuh untuk laporan panitia. (Juga dapat dipanggil otomatis oleh cron ke <code>POST /api/cron/pii-purge</code>.)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <label htmlFor="purge-phrase" className="mb-1 block text-xs font-bold">
              Ketik tepat <code>HAPUS-PII-H30</code> untuk konfirmasi
            </label>
            <input
              id="purge-phrase"
              value={purgePhrase}
              onChange={(e) => setPurgePhrase(e.target.value)}
              placeholder="HAPUS-PII-H30…"
              className="pb-input font-mono text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy || purgePhrase.trim() !== "HAPUS-PII-H30"}
            className="pb-btn-primary text-sm"
            style={{ backgroundColor: "var(--pb-danger)", borderColor: "var(--pb-danger)", color: "#FAF6EE" }}
          >
            Jalankan Pembersihan H+30
          </button>
        </div>
      </form>

      {/* 3. Audit Log Viewer */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">3. Audit Log Aktivitas Sistem ({logs.length})</h2>
          <select
            aria-label="Filter jenis aksi audit"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="pb-input w-64 text-sm"
          >
            <option value="ALL">Semua Aksi Audit</option>
            <option value="APPROVE_PAYMENT">APPROVE_PAYMENT</option>
            <option value="CANCEL_RESTOCK">CANCEL_RESTOCK</option>
            <option value="REDEEM_WRISTBAND">REDEEM_WRISTBAND</option>
            <option value="PAY_ONSITE_AND_REDEEM">PAY_ONSITE_AND_REDEEM</option>
            <option value="LATE_PAYMENT_DETECTED">LATE_PAYMENT_DETECTED</option>
            <option value="PUBLISH_CMS">PUBLISH_CMS</option>
            <option value="SWITCH_PHASE">SWITCH_PHASE</option>
            <option value="PII_PURGE_H30">PII_PURGE_H30</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded border" style={{ borderColor: "var(--pb-border-subtle)" }}>
          <table className="w-full text-left text-xs">
            <thead style={{ backgroundColor: "var(--pb-surface)" }}>
              <tr>
                <th className="px-3 py-3 font-semibold">Waktu</th>
                <th className="px-3 py-3 font-semibold">Pelaku</th>
                <th className="px-3 py-3 font-semibold">Aksi</th>
                <th className="px-3 py-3 font-semibold">Entitas</th>
                <th className="px-3 py-3 font-semibold">Ringkasan Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--pb-border-subtle)" }}>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center" style={{ color: "var(--pb-muted)" }}>
                    Tidak ada catatan audit pada filter ini.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums" style={{ color: "var(--pb-muted)" }}>
                      {formatDateTimeId(log.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{log.actorLabel}</td>
                    <td className="px-3 py-2.5 font-mono font-bold">{log.action}</td>
                    <td className="px-3 py-2.5">
                      {log.entityType} ({log.entityId.slice(0, 12)})
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 font-mono" style={{ color: "var(--pb-muted)" }}>
                      {JSON.stringify(log.metadataAfter ?? {})}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Teaser Subscribers (Phase 1) */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold">
          4. Pendaftar Pengingat Rilis Fase 1 ({subscribers.length})
        </h2>
        {subscribers.length === 0 ? (
          <p className="rounded border p-4 text-sm" style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}>
            Belum ada pendaftar pengingat rilis tiket.
          </p>
        ) : (
          <div className="overflow-x-auto rounded border" style={{ borderColor: "var(--pb-border-subtle)" }}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: "var(--pb-surface)" }}>
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Waktu Daftar</th>
                  <th className="px-3 py-2.5 font-semibold">Email</th>
                  <th className="px-3 py-2.5 font-semibold">WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--pb-border-subtle)" }}>
                {subscribers.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-3 py-2 tabular-nums">{formatDateTimeId(sub.createdAt)}</td>
                    <td className="px-3 py-2 font-medium">{sub.email}</td>
                    <td className="px-3 py-2 tabular-nums">{sub.phone ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

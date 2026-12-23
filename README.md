# Pena Basanta: Website Etalase & Pemesanan Tiket Teater Kelas 11

Implementasi lengkap berdasarkan **PRD Pena Basanta (Pendekatan A: Next.js Fullstack App Router + TypeScript + PostgreSQL/Drizzle)** dengan dukungan:
- **Dua jalur terpisah** dari Landing Page: eksplorasi 5 poster pementasan (`/pementasan/[slug]`) dan menu pemesanan langsung (`/pesan`) lengkap dengan Modal Preview Cepat sinopsis & trailer *lazy-load*.
- **Mesin tiket atomik lintas 3 jalur bayar** (Otomatis Payment Gateway Midtrans/Xendit + Sandbox Simulator, Transfer Bank Manual dengan kompresi browser & penyimpanan privat, dan Bayar di Sekolah dengan cap kuota, batas 1 booking aktif/WA, serta Cancel & Restock satuan & massal).
- **4 Fase Siklus Acara** (`TEASER`, `SALES`, `SHOWDAY`, `ARCHIVE`) dari satu saklar di Panel Super Admin.
- **Panel Loket Hari-H (`/loket`)** dengan pencarian Kode Booking + Nama, pemindai QR kamera (`jsQR`), terima pelunasan di tempat, anti *double-redeem* atomik, dan **Export CSV Cadangan Terpecah (`A-M` & `N-Z`)**.
- **Structured CMS & Theme Manager Nusantara (`/admin/cms`)** dengan validator kontras WCAG AA real-time (memblokir publikasi jika rasio < 4.5:1), Section Manager (Naik/Turun/Toggle), Live Preview Desktop & Mobile 375px, serta Editor 5 Pementasan (`/admin/shows`).
- **Keamanan & Privasi Lengkap**: `scrypt` + `timingSafeEqual`, sesi `HttpOnly`/`SameSite=Lax`, RBAC 2 role (`SUPER_ADMIN`, `LOKET_STAFF`), anti-IDOR `/lacak`, private storage + HMAC signed URL 5 menit, deteksi bukti transfer duplikat (`SHA-256`), verifikasi signature webhook PG + `LATE_PAYMENT_NEEDS_REVIEW`, Cloudflare Turnstile + rate limiting, CSP & header keamanan, Audit Log personal, serta pembersihan PII & bukti transfer **H+30** (`/admin/security` & `POST /api/cron/pii-purge`).

## Menjalankan Secara Lokal (Zero-Config dengan Embedded PostgreSQL PGlite)

1. Pasang dependensi:
   ```bash
   npm install
   ```
2. Jalankan server pengembangan (database PostgreSQL lokal otomatis dibuat di `./data/pglite` beserta data awal `[REAL DATA]`):
   ```bash
   npm run dev
   ```
3. Buka `http://localhost:3000`.

### Akun Awal Pengembangan (`/masuk`)
Ubah lewat variabel lingkungan `.env.local` sebelum produksi:
- **Super Admin:** `admin@penabasanta.sch.id` / `PenbasAdmin!2026`
- **Petugas Loket:** `loket1@penabasanta.sch.id` / `PenbasLoket!2026`

## Menjalankan Uji Otomatis (Vitest) & Build Produksi

```bash
npm run typecheck
npm test
npm run build
```

## Konfigurasi Produksi (Vercel + Supabase/Neon)
Salin `.env.example` menjadi `.env.local` (atau set di Environment Variables Vercel):
- Isi `DATABASE_URL` dengan PostgreSQL Supabase/Neon (pooler PgBouncer didukung).
- Isi `APP_SECRET` (>= 32 karakter acak) dan `CRON_SECRET`.
- Isi kunci `MIDTRANS_SERVER_KEY` (atau `XENDIT_SECRET_KEY` + `XENDIT_WEBHOOK_TOKEN`) dan ubah `PAYMENT_GATEWAY_PROVIDER` ke `MIDTRANS` atau `XENDIT` setelah KYC disetujui.
- Isi `NEXT_PUBLIC_TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` dari Cloudflare Turnstile.
- Isi `RESEND_API_KEY` atau `BREVO_API_KEY` untuk email otomatis (unduh E-Ticket PNG/PDF mandiri di browser selalu aktif sebagai jalur utama).
- Opsional: isi `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` untuk rate limiting terdistribusi saat *war tiket*.

# Product Requirements Document (PRD): Website Tiket & Festival Teater Pena Basanta

- **Status:** Draft Final (Menunggu Review Builder & Persetujuan Pemilik Proyek)
- **Tanggal:** 22 Desember 2026
- **Nama Produk:** Pena Basanta (Website Etalase & Pemesanan Tiket Teater Kelas 11)
- **Gaya Visual:** Nusantara Kontemporer (Terstruktur & Lulus WCAG AA)
- **Pendekatan Teknis Terpilih:** Pendekatan A (Next.js Fullstack + PostgreSQL Supabase/Neon)
- **Mode Antislop:** `DURING` (diterapkan sejak perancangan spesifikasi UI, copy, aksesibilitas, dan integritas data)

> **Catatan Kejujuran Data (`antislop` R-17, R-23, R-36, R-38):** Seluruh data faktual acara yang belum final (nama sekolah, tanggal, lokasi, harga tiket, kapasitas kursi, nama 5 kelas, judul 5 teater, sinopsis, trailer, logo, dan rekening panitia) ditandai secara eksplisit sebagai `[REAL DATA - Diatur di Admin]`. Tidak ada angka, testimoni, atau identitas fiktif yang disamarkan sebagai data asli.

---

## 1. Ringkasan Produk, Tujuan, & Lingkup

### 1.1 Gambaran Umum & Tujuan Utama
**Pena Basanta** adalah pentas teater siswa kelas 11 yang menampilkan **5 pementasan teater** dari **5 kelas** (1 kelas mengirim 1 pementasan). Website ini dibangun bukan sekadar memindahkan pencatatan tiket dari manual ke daring, melainkan menghadirkan Pena Basanta sebagai festival teater yang utuh: penonton (warga sekolah, orang tua, alumni, hingga masyarakat umum) dapat mengenal karya tiap kelas melalui poster, sinopsis, dan trailer terlebih dahulu sebelum memesan tiket, lalu menukarkannya menjadi gelang masuk di loket Hari-H tanpa kekacauan kuota.

Website juga dirancang untuk **berkembang mengikuti 4 fase siklus acara** (Teaser, Penjualan Tiket, Hari-H, hingga Arsip Digital) dan menyediakan **Halaman Admin (Structured CMS + Theme & Section Manager)** agar panitia dapat mengubah isi maupun tampilan halaman depan secara menyeluruh tanpa menyentuh kode dan tanpa merusak tampilan di ponsel.

### 1.2 Target Pengguna & Persona

| Persona | Kebutuhan Utama | Konteks & Kendala Nyata |
|---|---|---|
| **Siswa & Warga Sekolah** | Melihat poster/trailer tiap kelas, mendukung kelas teman, memesan tiket dengan cepat (QRIS, transfer, atau bayar di sekolah). | Mayoritas akses lewat HP di jam istirahat/sinyal sekolah; rawan memesan berkelompok (hingga 5 tiket). |
| **Orang Tua & Keluarga** | Memahami jadwal tampil anak, cara kerja 5 pementasan, membeli tiket tanpa ribet membuat akun, mudah menemukan tiket saat Hari-H. | Jarang memeriksa folder spam email; sering memakai HP kelas menengah; membutuhkan instruksi pembayaran dan aturan loket yang sangat jelas. |
| **Penonton Umum & Alumni** | Menilai kualitas acara lewat trailer dan sinopsis sebelum membeli, pembayaran digital cepat (QRIS/VA). | Tidak tahu konteks internal sekolah (butuh penjelasan singkat apa itu Pena Basanta dan arti 5 kelas = 5 teater). |
| **Super Admin (Panitia Inti)** | Mengubah konten & tampilan halaman depan, mengubah skema/harga/kuota tiket kapan saja, memverifikasi transfer manual, membatalkan pesanan fiktif (restock), memantau kas. | Dikelola siswa SMA dengan waktu sempit; membutuhkan antarmuka aman agar tidak merusak desain HP atau stok tiket. |
| **Petugas Loket (Hari-H)** | Mencari Kode Booking + Nama dengan cepat, menerima pelunasan jalur Bayar di Sekolah, menandai gelang sudah diambil tanpa duplikasi. | Bekerja di bawah tekanan antrean padat sebelum *open gate*, sering di ruang dengan sinyal seluler lemah. |

### 1.3 Goals, Non-Goals, & Anti-Goals

**Goals (Target Wajib Tercapai):**
1. Menyediakan **dua jalur terpisah** dari Landing Page: jalur eksplorasi visual (scroll poster 5 kelas -> klik ke halaman detail sinopsis/trailer) dan jalur menu khusus pemesanan tiket (dengan preview cepat sinopsis/trailer/poster).
2. Menjamin **nol *overselling*** lintas 3 jalur pembayaran (Otomatis PG, Manual Transfer ACC Admin, Bayar di Sekolah) lewat pemotongan stok atomik real-time di database.
3. Memungkinkan Super Admin mengatur ulang skema tiket (default: 1 harga rata kursi bebas, dapat diubah menjadi All-Access, Per-Kelas/Sesi, Bundling, atau Multi-Batch Harga) serta mengubah seluruh konten dan tema tampilan depan lewat Structured CMS.
4. Mengoperasikan penukaran gelang Hari-H berbasis **Kode Booking + Nama Pemesan** (wajib sekaligus per kode booking) dengan dukungan fallback offline saat sinyal gedung terganggu.
5. Menjalankan evolusi website lintas 4 fase acara (Teaser -> Penjualan -> Hari-H -> Arsip) cukup dari satu saklar di Admin.

**Non-Goals (Di Luar Lingkup rilis v1 / MVP):**
- Pemilihan nomor kursi interaktif (*interactive seat map*), karena sistem awal adalah kursi bebas (*free seating*).
- Pembuatan akun / login wajib bagi pembeli (seluruh pembeli menggunakan Guest Checkout).
- Pengiriman notifikasi WhatsApp otomatis melalui API berbayar pihak ketiga (digantikan unduh mandiri di web + Email otomatis + tombol kirim cepat `wa.me` dari Admin).
- Drag-and-drop Visual Page Builder bebas ala Elementor/Canva (digantikan Structured CMS + Theme & Section Manager agar tata letak HP dan kontras WCAG terjaga).
- Sistem refund otomatis (seluruh tiket bersifat *non-refundable*).

**Anti-Goals (Kegagalan Walau Sistem Secara Teknis Berjalan):**
- Kuota tiket terlihat habis di mata pembeli QRIS padahal sebenarnya dikunci oleh pesanan fiktif jalur Bayar di Sekolah.
- Antrean loket Hari-H macet hingga panitia kembali ke catatan kertas karena petugas kesulitan mencari kode atau bingung menangani rombongan yang datang terpisah.
- Perubahan warna/konten di Admin membuat teks di halaman depan tidak terbaca di layar HP di bawah sinar matahari.
- Data pribadi pembeli (nomor WA, email, dan foto bukti transfer rekening orang tua) dapat diakses publik lewat tebakan URL atau tidak dihapus setelah acara usai.

### 1.4 Metrik Keberhasilan

| Dimensi | Metrik | Target Operasional |
|---|---|---|
| Integritas Inventori | Jumlah insiden *overselling* lintas 3 jalur bayar | `0` insiden |
| Kecepatan Loket Hari-H | Waktu validasi + serah terima gelang per kode booking (jalur lunas) | `< 20 detik` |
| Keandalan Akses Mobile | Skor fungsional mobile (nol horizontal overflow, tap target >= 44px, kontras WCAG AA) | `100%` halaman lulus |
| Konversi Jalur Publik | Rasio klik dari Detail Poster & Menu Pesan menuju transaksi `PAID` | `[REAL DATA - Diukur saat fase jualan]` |
| Kapasitas & Target Jual | Total kursi tersedia dan target tiket terjual | `[REAL DATA - Diatur di akhir]` |

---

## 2. Pendekatan Arsitektur & Keputusan Desain

### 2.1 Perbandingan Tiga Pendekatan

Sebelum mengunci spesifikasi ini, tiga pendekatan arsitektur dievaluasi bersama masukan LLM Council:

| Pendekatan | Deskripsi Singkat | Kelebihan | Trade-Off | Keputusan |
|---|---|---|---|---|
| **A. Next.js Fullstack + PostgreSQL (Supabase/Neon)** | Satu repositori TypeScript (App Router) melayani halaman publik SSR/ISR, API/Server Actions transaksi atomik PostgreSQL, Private Storage, dan Admin Panel kustom (shadcn/ui + Tailwind). | Kontrol visual & animasi Nusantara maksimal; sangat cepat di HP (SSR/ISR + optimasi gambar); mendukung free-tier (Vercel + Supabase/Neon) untuk skala sekolah sekaligus mudah naik skala. | UI Admin Panel perlu dibangun menggunakan komponen standar (tidak instan seperti Filament). | **DIPILIH** |
| **B. Laravel + Filament (PHP Monolith)** | Monolith PHP untuk halaman depan dan paket Filament untuk Admin Panel 2 role, CRUD, verifikasi transfer, dan export CSV. | Pembangunan Admin Panel paling cepat (2 sampai 3 hari); ekosistem PHP matang untuk tim yang terbiasa VPS. | Membutuhkan VPS/hosting PHP berbayar sejak hari pertama; interaksi visual Nusantara modern butuh lapisan frontend tambahan. | Ditolak |
| **C. Hybrid Headless CMS (Payload/Directus + Frontend Terpisah)** | Memisahkan pengelolaan konten tampilan di CMS headless dengan mesin transaksi tiket di backend terpisah. | Pengalaman edit konten paling kaya di sisi editorial. | Mengelola dua sistem terpisah menambah kerumitan sinkronisasi data, deployment, dan titik gagal bagi tim kepanitiaan sekolah. | Ditolak |

### 2.2 Pengaman Kritis Hasil Stress-Test LLM Council (Terkunci di PRD)
Seluruh temuan kritis dari 5 advisor dan 5 blind peer reviewer berikut dimasukkan langsung sebagai syarat wajib sistem:
1. **Model Data Terpisah:** Memisahkan kapasitas fisik (`show_sessions`) dari kemasan komersial (`ticket_products` + `ticket_product_sessions`) serta membekukan hak beli dalam *immutable snapshot* (`booking_orders`).
2. **Pengaman Jalur Bayar di Sekolah (Tanpa Auto-Hangus):** Karena kebijakan pemilik tidak memakai auto-hangus, sistem menerapkan **Cap Kuota Jalur Bayar di Sekolah** yang bisa diatur Super Admin (misal default 25% dari total kapasitas dan bisa di-toggle buka/tutup), Cloudflare Turnstile, rate limit IP, batas 1 pesanan aktif belum lunas per nomor WA, serta aksi **"Cancel & Restock"** atomik (satuan & massal).
3. **Status Khusus Late Settlement:** Webhook Payment Gateway atau transfer manual yang masuk terlambat setelah pesanan dibatalkan/di-restock otomatis masuk status `LATE_PAYMENT_NEEDS_REVIEW` (memicu peringatan di Admin, tidak membuat stok minus).
4. **Keamanan Guest Checkout & Privasi:** Kode Booking acak non-sekuensial (`PB-XXXX-XXXX`), lacak mandiri butuh Kode Booking + 4 digit terakhir WA/Email, bukti transfer disimpan di *private storage* (signed URL), dan penghapusan otomatis data PII + bukti transfer pada H+30.
5. **Audit Log Personal:** Meski hanya 2 role (Super Admin dan Petugas Loket), setiap personel menggunakan akun login pribadi agar aksi ACC, Cancel/Restock, terima tunai, dan Tukar Gelang tercatat lengkap (`actor_id` + timestamp).
6. **Percepatan Loket & Fallback Sinyal Mati:** QR code opsional di e-ticket berfungsi sebagai shortcut untuk mengisi otomatis kolom Kode Booking saat dipindai kamera HP petugas (validasi tetap Kode Booking + Nama), ditambah export CSV terpecah per rentang alfabet (misal A-M dan N-Z) untuk mencegah *double-redeem* saat sinyal gedung mati.
7. **Pertumbuhan Organik Aman:** Kolom opsional dukungan kelas & tautan referral `?kelas=[slug]` (tampilan publik/barometer hanya menghitung tiket berstatus `PAID` agar kebal spam) serta unduhan kartu **"Aku Hadir" 9:16** (render di browser, tanpa kode booking) siap unggah IG Story.

---

## 3. Arsitektur Informasi & Alur Dua Jalur Terpisah

### 3.1 Peta Situs & Navigasi Publik (Patuh R-24)
Navbar hanya menampilkan tujuan yang benar-benar aktif pada fase saat ini. Tidak boleh ada tautan kosong atau halaman yang belum dibuat.

| Route | Nama Menu / Halaman | Ketersediaan per Fase | Fungsi Utama |
|---|---|---|---|
| `/` | Beranda (Landing Page) | Semua fase (konten menyesuaikan fase) | Gerbang utama Nusantara, jalur eksplorasi 5 poster di bawah halaman, informasi acara. |
| `/pementasan/[slug]` | Detail Pementasan (5 halaman kelas) | Semua fase (Fase 1 bisa mode teaser) | Poster besar, sinopsis penuh, trailer YouTube/IG, pemeran & kru, jadwal panggung, tombol pesan. |
| `/pesan` | **Pesan Tiket** (Menu Khusus Jalur 2) | Fase 2 & Fase 3 (Fase 1 mengarah ke pengingat rilis; Fase 4 disembunyikan) | Ruang pemesanan langsung lengkap dengan preview cepat sinopsis/trailer/poster 5 kelas. |
| `/lacak` | Cek & Unduh Tiket | Fase 2, Fase 3, Fase 4 | Melacak status pesanan, upload/re-upload bukti transfer, unduh E-Ticket & kartu IG Story 9:16. |
| `/tiket/[token]` | Halaman E-Ticket Pribadi | Fase 2, Fase 3 | Akses langsung pasca-checkout memakai token berentropi tinggi (juga bisa diakses via `/lacak`). |
| `/admin` | Panel Super Admin | Semua fase (login wajib) | Structured CMS, Theme & Section Manager, Manajemen Tiket, Keuangan/ACC, Audit Log. |
| `/loket` | Panel Petugas Loket | Fase 2 & Fase 3 (login wajib) | Pencarian instan Kode Booking + Nama, QR shortcut, terima bayar di tempat, Tukar Gelang. |

### 3.2 Diagram Alur Dua Jalur Terpisah dari Landing Page

```mermaid
flowchart TD
    LP["Landing Page Nusantara (/)"] -->|"Jalur 1: Scroll ke Bawah"| POSTERS["Etalase 5 Poster Pementasan Kelas"]
    LP -->|"Jalur 2: Klik Menu 'Pesan Tiket'"| ORDER["Halaman Pesan Tiket (/pesan)"]

    POSTERS -->|"Klik Salah Satu Poster"| DETAIL["Halaman Detail Pementasan (/pementasan/slug)"]
    DETAIL -->|"Baca Sinopsis, Tonton Trailer, Cek Kru & Jadwal"| CTA_D["Klik 'Pesan Tiket Sekarang' (?kelas=slug)"]
    CTA_D --> ORDER

    ORDER -->|"Opsional: Klik 'Intip Sinopsis & Trailer'"| PREVIEW["Modal Preview Cepat (Poster, Sinopsis Ringkas, Trailer)"]
    PREVIEW -->|"Tutup Modal / Lanjut Pilih Tiket"| CHECKOUT["Form Guest Checkout (Maks 5 Tiket, Draft localStorage)"]
    ORDER -->|"Langsung Pilih Tiket"| CHECKOUT

    CHECKOUT -->|"Jalur A: Otomatis"| PG["Payment Gateway (QRIS / VA / E-Wallet)"]
    CHECKOUT -->|"Jalur B: Transfer Manual"| MAN["Instruksi Rekening + Upload Bukti (Kompresi Browser)"]
    CHECKOUT -->|"Jalur C: Bayar di Sekolah"| ONSITE["Reservasi Stok (Cap Kuota Admin, Tanpa Auto-Hangus)"]

    PG -->|"Webhook Lunas"| ETICKET["Halaman E-Ticket + Email + Kartu IG Story 9:16"]
    MAN -->|"ACC Super Admin"| ETICKET
    ONSITE -->|"Bayar di Loket / Sekolah"| ETICKET

    ETICKET -->|"Hari-H di Loket"| LOKET["Validasi Kode Booking + Nama -> Tukar Gelang (Wajib Sekaligus)"]
```

### 3.3 Spesifikasi Detail Halaman Publik

#### A. Landing Page Nusantara (`/`)
Disusun dengan variasi komposisi antar-section (tidak monoton) dan seluruh teks serta urutan section dikelola dari Admin:
1. **Navbar Ringkas:** Logo/teks `[REAL DATA: Pena Basanta]`, tautan nyata (`Beranda`, `Pementasan`, `Pesan Tiket` [tombol kontras utama], `Cek Tiket`), serta toggle mode terang/gelap (jika diaktifkan Admin).
2. **Hero Panggung Nusantara:** Judul acara, tanggal & lokasi (`[REAL DATA]`), penjelasan 1 kalimat yang ramah tamu luar mengenai konsep **5 kelas = 5 pementasan teater**, dan 2 aksi jelas: CTA utama (`Pesan Tiket Pena Basanta`) menuju `/pesan` dan aksi sekunder (`Lihat 5 Pementasan`) yang mengarahkan scroll halus ke etalase poster.
3. **Ringkasan Acara & Pengenalan Festival:** Menjelaskan alur rangkaian 5 pementasan (apakah 1 tiket berlaku untuk semua atau per sesi sesuai pengaturan skema aktif Admin), sehingga tamu luar tidak kebingungan.
4. **Etalase 5 Poster Pementasan (Inti Jalur 1):**
   - Menampilkan 5 kartu poster berkarakter (rasio poster 2:3 atau 4:5) yang masing-masing membawa **warna aksen dan ornamen motif daerah** tiap kelas.
   - Setiap kartu menampilkan Poster, Nama Kelas, Judul Pementasan, Genre/Tema singkat, dan tanda status (Teaser / Jadwal Tampil).
   - Klik pada poster membawa pengunjung ke halaman terpisah `/pementasan/[slug]` untuk membaca deskripsi lengkap, sinopsis, dan menonton trailer.
5. **Barometer Antusiasme 5 Kelas (Opsional Toggle Admin):** Menampilkan dukungan kelas berdasarkan transaksi `PAID` saja (bukan pesanan belum bayar) bila diaktifkan Admin saat fase penjualan.
6. **Informasi Hari-H, Lokasi, & Aturan Ruang Teater:** Alamat gedung (`[REAL DATA]`), jam buka loket penukaran gelang, aturan penting (penukaran gelang wajib sekaligus per kode booking, batas keterlambatan masuk ruang teater, aturan keluar-masuk antar sesi, dan akses prioritas bagi orang tua/lansia/disabilitas).
7. **FAQ Khusus Pena Basanta (Patuh R-28):** Hanya berisi pertanyaan nyata calon penonton (cara tukar gelang, perbedaan 3 metode bayar, aturan rombongan maks 5 tiket, kebijakan non-refundable & nama terkunci, lupa kode booking). Dapat diedit/disembunyikan di Admin.
8. **Footer Ringkas:** Identitas panitia kelas 11 (`[REAL DATA]`), kontak resmi panitia (Instagram/WhatsApp/Email), tautan langsung `Cek Tiket`, dan pemberitahuan privasi data.

#### B. Halaman Detail Pementasan (`/pementasan/[slug]`)
Halaman eksklusif untuk masing-masing dari 5 pementasan:
- **Header Visual Beridentitas Daerah:** Mengambil token warna dan motif pembatas khas kelas terkait (terkunci lulus WCAG AA).
- **Poster Resolusi Tinggi + Meta Pertunjukan:** Nama kelas, judul pementasan, estimasi durasi, jadwal/urutan tampil (`[REAL DATA]`), rating usia jika relevan.
- **Sinopsis Lengkap & Latar Cerita:** Teks editorial mudah dibaca (maksimal lebar baca 65-75 karakter).
- **Pemutar Trailer (YouTube / Instagram Embed Lazy-Load):** Menampilkan gambar pratinjau ringan dengan tombol `Putar Trailer` (`<button>` dengan `aria-label` jelas). Iframe YouTube/IG baru dimuat saat tombol diklik agar hemat kuota dan cepat di HP menengah.
- **Daftar Pemeran, Sutradara, & Kru:** Daftar terstruktur yang di Fase Hari-H berfungsi sebagai **Digital Playbill** bagi penonton di ruang tunggu.
- **Sticky/Prominent CTA Pemesanan:** Tombol spesifik `Pesan Tiket untuk Dukung [Nama Kelas]` yang mengarahkan ke `/pesan?kelas=[slug]` (otomatis mengisi kolom dukungan kelas).
- **Navigasi Pementasan Lainnya:** Tautan cepat ke 4 poster kelas lainnya agar pengunjung bisa menjelajah seluruh karya tanpa kembali ke atas.

#### C. Halaman Khusus Pemesanan Tiket (`/pesan`, Jalur 2)
Dirancang bagi pengunjung yang datang dari menu `Pesan Tiket` agar bisa langsung memesan tanpa kehilangan kesempatan melihat karya 5 kelas:
1. **Strip Preview Cepat 5 Pementasan:** Deretan kartu mini/tab 5 kelas di bagian atas halaman pesan. Klik tombol `Lihat Sinopsis & Trailer` membuka **Modal Preview Cepat** (patuh WAI-ARIA Dialog: focus trap, `Escape` untuk tutup) berisi poster, sinopsis ringkas, dan pemutar trailer *lazy-load*, plus tautan ke halaman detail penuh.
2. **Pemilihan Produk Tiket & Jumlah:**
   - Menampilkan skema tiket aktif dari Admin (default: 1 harga rata kursi bebas; otomatis beradaptasi jika Admin mengaktifkan tiket per kelas, All-Access, bundling, atau multi-batch Early Bird/Reguler).
   - Menampilkan sisa kuota real-time (atau indikator `Kuota Tersedia` / `Sisa Sedikit` / `Habis`) secara jujur dari database.
   - Stepper jumlah tiket: minimum `1`, maksimum `5` tiket per transaksi (sesuai aturan).
3. **Form Guest Checkout (Minim Friksi & Tahan Reload HP):**
   - Field wajib dengan `<label for>` terlihat: **Nama Lengkap Pemesan** (disertai catatan tegas bahwa nama terkunci dan harus sesuai saat tukar gelang), **Nomor WhatsApp** (validasi inline format `08...` / `+62...`), **Email Aktif** (validasi format untuk kirim e-ticket), **Kategori Penonton** (`Siswa`, `Guru/Staf`, `Orang Tua/Keluarga`, `Alumni`, `Umum`).
   - Field opsional: **Mendukung Pementasan Kelas Mana?** (terisi otomatis bila datang dari `?kelas=[slug]`, bisa diubah atau dibiarkan kosong).
   - **Auto-Save Draft (`localStorage`):** Isian form disimpan sementara di browser selama 30 menit agar bila browser HP RAM kecil melakukan reload saat pembeli berpindah aplikasi ke m-banking, data tidak hilang dan mencegah pemesanan ganda.
4. **Pemilihan Metode Pembayaran (Menyesuaikan Toggle Admin):**
   - **Otomatis (QRIS / Virtual Account / E-Wallet):** Menampilkan rincian harga tiket + biaya layanan/MDR (jika dibebankan ke pembeli sesuai setting Admin). Status langsung lunas sesaat setelah bayar.
   - **Transfer Bank Manual (Konfirmasi Admin):** Menampilkan nomor rekening & nama penerima (`[REAL DATA]`), nominal transfer (opsional kode unik 3 digit agar bendahara mudah cocokkan), dan form unggah bukti transfer (gambar dikompresi otomatis di browser < 500 KB sebelum diunggah).
   - **Pesan Sekarang, Bayar di Sekolah:** Hanya tampil jika diaktifkan Admin dan kuota cap jalur ini masih tersedia. Menampilkan penjelasan kapan dan di mana pembayaran dilakukan di sekolah/loket sebelum acara.
5. **Kotak Persetujuan Aturan (Wajib Centang Sebelum Submit):**
   - Menyatakan pembeli paham bahwa: (a) maksimal 5 tiket/transaksi, (b) tiket tidak dapat dikembalikan (*non-refundable*) dan nama pemesan terkunci, (c) penukaran gelang di loket Hari-H wajib dilakukan **sekaligus untuk seluruh tiket dalam satu kode booking**.
6. **Proteksi Anti-Bot:** Widget Cloudflare Turnstile berjalan mulus sebelum transaksi diproses.

#### D. Halaman Lacak & E-Ticket Mandiri (`/lacak` & `/tiket/[token]`)
- **Pencarian Mandiri Aman (Anti-IDOR):** Pengunjung memasukkan **Kode Booking** (contoh format `PB-8K4M-9X2Q`) dan **4 digit terakhir nomor WA** atau **Email** yang dipakai saat memesan.
- **Tampilan Status Transaksi:** Menggunakan warna + ikon + label teks (tidak pernah warna saja, patuh `antislop-human`):
  - `Menunggu Pembayaran Otomatis` (tombol lanjutkan bayar QRIS/VA)
  - `Menunggu Upload / Verifikasi Bukti Transfer` (tombol unggah atau perbaiki bukti jika ditolak admin, disertai catatan penolakan)
  - `Terdaftar - Bayar di Sekolah` (instruksi lokasi & jam bayar, beserta nominal tagihan)
  - `Lunas - Siap Tukar Gelang` (menampilkan Kode Booking besar, Nama Pemesan, Jumlah Tiket, QR shortcut opsional, dan peringatan tukar gelang wajib sekaligus)
  - `Sudah Tukar Gelang` (stempel waktu penukaran)
  - `Dibatalkan` / `Perlu Review Panitia` (`LATE_PAYMENT_NEEDS_REVIEW`, menampilkan tombol hubungi panitia)
- **Unduh Mandiri di Browser (Jalur Utama Tanpa Bergantung Email):**
  - Tombol `Unduh E-Ticket (PNG/PDF)`: menyimpan kartu tiket ke galeri HP agar tetap bisa dibuka di lokasi tanpa sinyal internet.
  - Tombol `Unduh Kartu "Aku Hadir" (IG Story 9:16)`: dirender langsung lewat Canvas di browser memakai poster/motif kelas pilihan **tanpa menampilkan Kode Booking dan QR** agar aman dibagikan ke media sosial.

---

## 4. Strategi Evolusi Website (4 Fase Siklus Acara)

Website Pena Basanta tumbuh bersama lini masa produksi teater kelas 11. Super Admin cukup mengubah satu pengaturan **`event_phase`** di Panel Admin (dengan pratinjau dulu sebelum *Publish*) untuk menggeser fungsi dan tampilan seluruh situs:

```mermaid
flowchart LR
    F1["Fase 1: Teaser & Coming Soon"] -->|"Buka Penjualan"| F2["Fase 2: Penjualan Tiket"]
    F2 -->|"Pagi Hari-H"| F3["Fase 3: Showday / Hari-H"]
    F3 -->|"Setelah Acara Selesai"| F4["Fase 4: Arsip Digital"]
```

### 4.1 Matriks Perilaku Website per Fase

| Komponen / Halaman | Fase 1: Teaser | Fase 2: Penjualan Tiket | Fase 3: Hari-H (Showday) | Fase 4: Arsip Digital |
|---|---|---|---|---|
| **Hero Landing Page** | Countdown rilis tiket + pengenalan Pena Basanta + form pengingat email/WA | CTA utama `Pesan Tiket Pena Basanta` + info batch harga aktif | Banner **Acara Berlangsung Hari Ini**, tombol cepat `Cek Kode Booking`, jam buka loket & rundown live | Banner ucapan terima kasih + rangkuman statistik nyata terverifikasi (`[REAL DATA]`) |
| **5 Poster Kelas** | Bisa dibuka satu per satu (tiap kelas punya toggle `Teaser Terkunci / Terbuka` untuk strategi *poster reveal*) | Semua 5 poster aktif penuh menuju sinopsis, trailer, dan tombol pesan | Berfungsi sebagai **Digital Playbill** (urutan tampil live, sinopsis, daftar pemain/kru) | Menjadi etalase dokumentasi foto & rekaman pementasan tiap kelas |
| **Menu `/pesan`** | Mengarah ke form pengingat rilis tiket (belum bisa transaksi) | Aktif penuh (3 jalur bayar sesuai toggle Admin) | Tetap aktif jika masih ada kuota OTS, atau tampil `Penjualan Daring Ditutup - Beli di Loket` | Nonaktif / disembunyikan dari navbar (R-24) |
| **Info Ruang & Loket** | Info tanggal & lokasi tentatif (`[REAL DATA]`) | Info lokasi & aturan tiket lengkap | Dipindah ke posisi atas halaman: peta gedung, pemisahan Loket Lunas vs Loket Bayar di Sekolah, aturan telat & akses lansia | Disembunyikan, diganti galeri dokumentasi & daftar panitia/sponsor |
| **Panel `/loket`** | Mode latihan / uji coba (*dry-run*) | Siap untuk penukaran awal / terima bayar di sekolah | **Mode Aktif Penuh** + Export CSV terpecah per loket (backup offline) | Mode baca saja (laporan akhir kehadiran) |

### 4.2 Roadmap Perkembangan Pasca-MVP (v2 / v3)
Jika sekolah ingin melanjutkan Pena Basanta di tahun-tahun berikutnya, arsitektur ini disiapkan agar mudah diperluas tanpa bangun ulang:
- **v2 (Edisi Tahunan Multi-Tahun):** Menambahkan entitas `editions` (misal Pena Basanta 2026, 2027) sehingga arsip angkatan lama tersimpan di `/arsip/2026` sementara angkatan baru langsung memakai mesin yang sama dengan tema Nusantara baru.
- **v2 (Pre-Order Merchandise & Apresiasi Penonton):** Menambahkan item *add-on* merchandise (gantungan kunci, buku program cetak) saat checkout serta papan apresiasi / voting pementasan favorit khusus pemegang kode booking berstatus `PAID`/`REDEEMED`.

---

## 5. Mesin Tiket, Inventori Real-Time, & State Machine Pembayaran

### 5.1 Arsitektur Inventori Fleksibel (Anti-Konflik Ubah Skema)
Karena pemilik proyek menginginkan skema tiket default berupa **satu harga rata kursi bebas** namun **dapat diatur ulang kapan saja dari Admin** (misal beralih ke Per-Kelas, All-Access, Bundling, atau Batch Early Bird/Reguler/OTS), desain data memisahkan kapasitas fisik dari kemasan harga:
- **`show_sessions` (Kapasitas Fisik):** Mewakili sesi panggung riil (1 sesi gabungan All-Access jika 5 kelas tampil dalam satu rangkaian utuh, ATAU 5 sesi terpisah per kelas jika penonton berganti antar sesi). Setiap sesi memiliki `physical_capacity` dan `booked_count`.
- **`ticket_products` (Kemasan Komersial):** Produk yang dibeli pengunjung (contoh: *Tiket Reguler Pena Basanta*, *Presale 1*, *Tiket Khusus Kelas XI-A*, atau *Paket Bundling 5 Kelas*). Memiliki harga, periode aktif, status tampil, dan opsional kuota produk sendiri.
- **`ticket_product_sessions` (Pivot Entitlement):** Menghubungkan 1 `ticket_product` ke 1 atau ke seluruh 5 `show_sessions`. Saat produk All-Access dibeli sebanyak `qty`, transaksi SQL mengurangi/menambah `booked_count` pada seluruh sesi terkait secara atomik dalam 1 transaksi.
- **`booking_orders` (Immutable Snapshot):** Membekukan nama produk, harga satuan, biaya layanan, nama pemesan, daftar `session_ids` yang berhak ditonton, dan aturan pada detik transaksi dibuat. Jika Super Admin mengubah harga atau skema tiket di tengah masa penjualan, seluruh tiket yang sudah terbit tetap sah tanpa rusak.
- **Pengaman Perubahan Skema di Admin:** Jika sudah ada transaksi aktif (`PAID` / `PENDING` / `RESERVED`), Admin hanya diizinkan **menambah atau menonaktifkan `ticket_product` baru** (tidak boleh menghapus produk atau menurunkan kapasitas di bawah jumlah tiket yang sudah terpesan).

### 5.2 State Machine Transaksi & Stok

```mermaid
stateDiagram-v2
    [*] --> PENDING_PG : Checkout Jalur Otomatis (Stok Dikunci Atomik)
    [*] --> PENDING_MANUAL : Checkout Transfer Manual (Stok Dikunci Atomik)
    [*] --> RESERVED_ONSITE : Checkout Bayar di Sekolah (Stok & Cap Dikunci Atomik)

    PENDING_PG --> PAID : Webhook PG Lunas (Idempoten)
    PENDING_PG --> CANCELLED : Expired PG / Gagal (Stok Kembali Atomik)

    PENDING_MANUAL --> PAID : ACC Super Admin (Audit Log)
    PENDING_MANUAL --> CANCELLED : Tolak & Restock Admin (Stok Kembali Atomik)

    RESERVED_ONSITE --> PAID : Lunas Tunai/QRIS di Sekolah atau Loket
    RESERVED_ONSITE --> CANCELLED : Cancel & Restock Manual Admin (Stok Kembali Atomik)

    CANCELLED --> LATE_PAYMENT_NEEDS_REVIEW : Webhook PG atau Transfer Masuk Terlambat
    LATE_PAYMENT_NEEDS_REVIEW --> PAID : Resolve Admin (Jika Stok Tersedia)
    LATE_PAYMENT_NEEDS_REVIEW --> CANCELLED : Refund Manual Panitia & Tutup Kasus

    PAID --> REDEEMED : Tukar Gelang di Loket (Atomik, Wajib Sekaligus)
    REDEEMED --> [*]
```

### 5.3 Aturan Detil Tiga Jalur Pembayaran

| Jalur Pembayaran | Mekanisme Stok | Verifikasi | Pengaman Khusus |
|---|---|---|---|
| **1. Otomatis (Payment Gateway: Midtrans/Xendit)** | Stok dikunci atomik saat invoice dibuat; otomatis rilis jika invoice PG kedaluwarsa (default 15-30 menit). | Webhook server-to-server otomatis dengan verifikasi signature & idempotency key. | Admin bisa mengatur biaya MDR (dibebankan ke pembeli secara transparan atau ditanggung panitia). **Wajib mulai proses KYC di Hari-1 proyek** (butuh 3-7 hari kerja); jalur ini bisa dimatikan sementara lewat toggle Admin sambil menunggu KYC aktif. |
| **2. Transfer Manual + Upload Bukti** | Stok dikunci atomik saat order dibuat. | Super Admin memeriksa foto bukti transfer di antrean verifikasi lalu klik `ACC` atau `Tolak` (bisa minta re-upload atau langsung `Cancel & Restock`). | Foto bukti transfer dikompresi di browser (< 500 KB), disimpan di *private storage* (akses via signed URL berumur pendek). Tampilkan tombol filter nominal & tanggal untuk mencegah bukti transfer editan/ganda (simpan hash file bukti untuk deteksi unggahan duplikat). |
| **3. Pesan di Web, Bayar di Sekolah** | Stok dikunci atomik saat order dibuat, sinkron real-time dengan jalur 1 & 2. **Tanpa batas auto-hangus** (hanya dibatalkan manual oleh Super Admin). | Pembeli membayar ke panitia di sekolah sebelum acara atau di Loket Bayar Hari-H -> status berubah ke `PAID`. | Dilindungi **Cap Kuota Jalur Bayar di Sekolah** (diatur Admin, default rekomendasi 25% dari total kapasitas + toggle buka/tutup jalur), Cloudflare Turnstile, rate limit IP, batas **maks 1 booking aktif belum lunas per nomor WA**, serta aksi **"Cancel & Restock" satuan & massal** berdasarkan filter tanggal pesan di Admin. |

### 5.4 Pengiriman E-Ticket & Komunikasi Pembeli
1. **Jalur Utama (Gratis & Andal):** E-Ticket langsung muncul di halaman `/tiket/[token]` sesaat setelah `PAID` (atau bisa diakses kapan saja lewat `/lacak`) dengan tombol `Unduh E-Ticket (PNG/PDF)`.
2. **Email Otomatis (Resend / Brevo):** Mengirimkan ringkasan kode booking, tautan `/tiket/[token]`, dan pengingat aturan tukar gelang. Karena kuota free-tier email umumnya 100 sampai 300 email/hari, kegagalan kirim email dicatat di log Admin (tidak membatalkan transaksi) dan tersedia tombol `Kirim Ulang Email`.
3. **WhatsApp Tanpa Biaya API:** Di dashboard Admin tersedia tombol `Kirim via WhatsApp` (deep-link `wa.me/62...` dengan template pesan terisi otomatis: Nama, Kode Booking, Status, Tautan E-Ticket) bagi pembeli yang kesulitan menemukan email. Antarmuka Admin memberi catatan agar panitia hanya menggunakannya untuk bantuan per kasus (bukan blast massal beruntun yang berisiko memblokir nomor WA panitia).

---

## 6. Operasional Loket Hari-H (Tukar Gelang) & Protokol Offline

### 6.1 Antarmuka Khusus Petugas Loket (`/loket`)
Dirancang super ringan, tombol besar (tap target >= 48px), dan kontras sangat tinggi agar nyaman dipakai di ponsel petugas di luar ruangan/area gerbang:
1. **Pencarian Instan & QR Shortcut:** Satu kotak pencarian cepat untuk mengetik **Kode Booking** atau **Nama Pemesan**, ditambah tombol `Pindai QR` (menggunakan kamera browser) yang otomatis mengisi kolom Kode Booking untuk mempercepat antrean tanpa mengubah kebijakan verifikasi utama.
2. **Kartu Verifikasi Jelas:** Menampilkan **Nama Pemesan** (huruf besar), **Kode Booking**, **Jumlah Tiket / Gelang yang Harus Diberikan** (angka besar menyolok, contoh `4 GELANG`), **Status Pembayaran**, dan **Daftar Sesi/Kelas yang Dicakup**.
3. **Aksi Berdasarkan Status:**
   - Jika status **`PAID`**: Petugas mencocokkan nama/identitas singkat, menyerahkan seluruh gelang sejumlah tiket dalam kode booking tersebut (**wajib sekaligus semua, tidak parsial**), lalu menekan tombol `Konfirmasi Tukar Gelang (X Gelang)`.
   - Jika status **`RESERVED_ONSITE`** (Bayar di Sekolah): Tampil kotak jumlah tagihan tunai/QRIS statis loket. Petugas menekan `Terima Pembayaran & Tukar Gelang` (atau `Terima Pembayaran Saja` jika pembayaran dilakukan H-1 di sekolah).
   - Jika status **`REDEEMED`**: Layar menampilkan peringatan merah terang disertai ikon silang, jam penukaran, dan nama petugas sebelumnya (`Sudah ditukar pada 13:14 oleh [Nama Petugas]`) untuk mencegah penggunaan ulang tiket.
4. **Kunci Anti Double-Redeem:** Query database menggunakan kondisi atomik `UPDATE booking_orders SET status = 'REDEEMED', redeemed_at = NOW(), redeemed_by = $userId WHERE id = $id AND status = 'PAID' AND redeemed_at IS NULL`. Jika dua petugas menekan tombol pada detik yang sama, hanya satu yang berhasil.

### 6.2 SOP Lapangan & Protokol Sinyal Gedung Mati (Offline Fallback)
- **Pemisahan Jalur Antrean Fisik:** Panitia disarankan membagi minimal 2 meja loket: **Meja A (Sudah Lunas -> Ambil Gelang Cepat)** dan **Meja B (Bayar di Sekolah / Masalah Tiket)** agar transaksi tunai tidak menghambat antrean pembeli QRIS.
- **Export CSV Cadangan Terpecah:** 60 menit sebelum *open gate*, Super Admin dapat mengunduh paket **CSV Cadangan Loket** yang otomatis dipecah berdasarkan huruf awal Nama Pemesan (contoh: `File Loket 1: A-M`, `File Loket 2: N-Z`) atau prefiks kode. Jika internet gedung mati total, tiap meja loket hanya melayani rentang huruf miliknya sehingga mustahil terjadi *double-redeem* antar meja, lalu petugas menandai ulang ke sistem begitu sinyal pulih.

---

## 7. Halaman Admin: Structured CMS, Theme & Section Manager, & 2 Role

### 7.1 Matriks Hak Akses (2 Role, Login Personal Wajib)
Setiap panitia mendapatkan akun login email/username + password masing-masing (tidak berbagi 1 password bersama) agar **Audit Log** selalu akurat.

| Modul / Fitur | Super Admin | Petugas Loket |
|---|---|---|
| **CMS Teks, Section Manager, & Theme Nusantara** | Penuh (Edit, Preview, Publish) | Tidak ada akses |
| **Editor 5 Pementasan Kelas (Poster, Sinopsis, Trailer, Kru)** | Penuh | Baca saja |
| **Saklar 4 Fase Acara (`event_phase`)** | Penuh | Baca saja |
| **Konfigurasi Tiket, Harga, Kuota, Cap Bayar di Sekolah, MDR** | Penuh | Tidak ada akses |
| **Verifikasi Transfer Manual (ACC / Tolak) & Late Payment Review** | Penuh | Tidak ada akses |
| **Cancel & Restock Pesanan (Satuan / Massal)** | Penuh | Tidak ada akses |
| **Laporan Keuangan, Rekonsiliasi Kas, & Audit Log** | Penuh | Hanya ringkasan kasir pribadinya |
| **Validasi Kode Booking + Nama, Terima Bayar di Sekolah, Tukar Gelang** | Penuh | Penuh |
| **Export CSV Cadangan Loket (Terpecah A-M / N-Z)** | Penuh | Tidak ada akses |
| **Manajemen Akun Petugas Loket & Super Admin** | Penuh | Tidak ada akses |

### 7.2 Fitur "Ubah Tampilan Semua di Halaman Depan" (Structured CMS)
Memenuhi permintaan pemilik agar Admin bisa mengubah tampilan seluruh halaman depan sambil menjamin tampilan mobile dan kontras tidak rusak:

1. **Theme Manager Nusantara (Terkunci WCAG):**
   - **Mode Kanvas Utama:** Pilih default `Krem Lontar (Terang)`, `Hitam Kayu Panggung (Gelap)`, atau aktifkan tombol switch bagi pengunjung.
   - **Preset Palet Nusantara:** Memilih kombinasi warna aksen utama yang seluruhnya sudah diuji kontras WCAG AA (>= 4.5:1). Jika Admin memilih warna kustom, sistem menjalankan validator kontras real-time di panel Admin dan memblokir *Publish* bila rasio teks < 4.5:1.
   - **Pemilih Motif & Ornamen Nusantara:** Memilih gaya pembatas section dan aksen latar halus (Batik Parang, Songket, Mega Mendung, Tenun Ikat, atau Tanpa Motif) serta tingkat intensitas ornamen (Tipis / Sedang).
   - **Kurasi Tipografi:** Memilih pasangan font Display + Body yang telah dikurasi (misal *Playfair Display / Cormorant Garamond / Fraunces* untuk tajuk panggung + *Plus Jakarta Sans* untuk teks bacaan).
   - **Identitas & Aset:** Upload Logo Pena Basanta, Favicon, Banner Hero (Desktop & Mobile), serta Gambar OpenGraph (untuk pratinjau tautan saat dibagikan ke WhatsApp/Instagram).
2. **Section Manager (Landing Page Builder Terstruktur):**
   - Daftar seluruh section halaman depan dalam bentuk blok yang dapat **diubah urutannya (naik/turun)** dan **diaktifkan/disembunyikan (toggle)**.
   - Edit lengkap isi setiap section: judul, subjudul, paragraf, label tombol CTA, tautan tujuan (dipilih dari daftar route valid agar bebas broken link), foto/ilustrasi, daftar rundown, peta lokasi/link Google Maps, aturan ruang teater, dan item FAQ.
   - **Draft & Live Preview (Desktop + Mobile 375px):** Perubahan disimpan sebagai *draft* terlebih dahulu agar Super Admin bisa mengecek tampilan HP sebelum menekan `Publikasikan Perubahan`.
3. **Editor 5 Pementasan Kelas:**
   - CRUD terstruktur untuk 5 kelas: Nama Kelas, Slug URL, Judul Teater, Tagline singkat, Status Publikasi (`Terkunci/Teaser` vs `Terbuka`), Poster (rasio terstandar otomatis crop/compress), Link Trailer YouTube/Instagram (validasi URL otomatis), Sinopsis Singkat (untuk modal preview cepat), Sinopsis Penuh (untuk halaman detail), Daftar Pemeran & Kru, Jadwal/Urutan Tampil, serta Pilihan Identitas Warna & Motif Daerah Kelas (5 preset warna-warni Indonesia terverifikasi WCAG).
   - Di Fase 4 (Arsip): tambahan kolom Galeri Foto Dokumentasi dan Tautan Video Rekaman Pementasan.

---

## 8. Arah Desain Nusantara, Copywriting, & Standar Antislop (DURING)

### 8.1 Design Read & Three Dials (`antislop` Part 3)
> **Design Read:** Reading this as: website etalase festival dan pemesanan tiket teater sekolah untuk penonton umum serta warga sekolah, bergaya Nusantara kontemporer sinematik, dial **ENERGY 2 / RHYTHM 3 / MOTION 2**.

- **ENERGY 2 (Balanced Stage Presence):** Terasa megah seperti program festival teater resmi tanpa menjadi berisik atau menyulitkan orang tua saat checkout.
- **RHYTHM 3 (Asymmetric & Varied Composition):** Variasi komposisi antar-section yang kuat (Hero penuh berlatar panggung -> pengenalan editorial 2 kolom -> etalase 5 poster bergaya galeri sinema asimetris -> panel info praktis & aturan ruang), menghindari pola seragam kartu 3 kolom yang monoton (R-05).
- **MOTION 2 (Purposeful Transitions):** Scroll-reveal halus saat kartu poster muncul, transisi buka-tutup modal trailer, dan efek hover elevasi ringan pada poster. Seluruh animasi non-esensial berhenti otomatis pada `@media (prefers-reduced-motion: reduce)` (R-19, R-39).

### 8.2 Resolusi Konflik R-29 & R-37: "Warna-Warni Khas Indonesia"
Sesuai kesepakatan pemilik proyek untuk mematuhi aturan `antislop` R-29 (maksimal 2-3 warna inti + 1 aksen per layar) sekaligus mewujudkan identitas **warna-warni gabungan khas Indonesia**:
- **Kanvas inti tetap terkontrol** (Krem Lontar `#FAF6EE` atau Hitam Kayu Panggung `#16110D`, Teks Jati, dan aksen Emas/Marun) agar mata tidak lelah dan keterbacaan tetap tinggi.
- **Kekayaan warna-warni Nusantara hadir secara terstruktur** melalui **5 identitas warna & motif daerah pada 5 pementasan kelas** (Jawa/Soga, Sumatera/Songket Marun, Cirebon/Mega Mendung Indigo, Kalimantan-Melayu/Tenun Zamrud, Bali-NTT/Tenun Lembayung). Di halaman detail kelas, hanya warna identitas kelas tersebut yang mendominasi aksen sehingga tiap layar tetap rapi namun keseluruhan festival terasa penuh warna budaya Indonesia.

### 8.3 Palet Nusantara Terverifikasi WCAG AA (`contrast-check.py`, 18/18 PASS)
Seluruh pasangan warna berikut telah dihitung menggunakan skrip resmi `contrast-check.py` (ambang minimum WCAG AA: `4.5:1` teks normal, `3.0:1` teks besar >=18px dan batas komponen non-teks):

| Token / Penggunaan | Foreground | Background | Rasio Terukur | Status WCAG AA |
|---|---|---|---|---|
| **Terang:** Teks Utama (Kayu Jati) | `#1F1812` | `#FAF6EE` | `16.27:1` | PASS |
| **Terang:** Teks Sekunder (Cokelat Soga) | `#544639` | `#FAF6EE` | `8.43:1` | PASS |
| **Terang:** Aksen Emas Tua (Label/Tautan) | `#7A5608` | `#FAF6EE` | `6.16:1` | PASS |
| **Terang:** Tombol CTA Utama (Marun Songket) | `#FAF6EE` | `#9E2A2B` | `6.91:1` | PASS |
| **Gelap Panggung:** Teks Utama (Krem Lontar) | `#FAF6EE` | `#16110D` | `17.39:1` | PASS |
| **Gelap Panggung:** Teks Sekunder | `#D2C5B0` | `#16110D` | `11.03:1` | PASS |
| **Gelap Panggung:** Aksen Emas Panggung | `#E0A938` | `#16110D` | `8.84:1` | PASS |
| **Gelap Panggung:** Teks di Tombol Emas | `#16110D` | `#E0A938` | `8.84:1` | PASS |
| **Kelas 1 (Batik Parang Soga):** Terang / Gelap | `#7A4E1D` / `#E3A857` | `#FAF6EE` / `#16110D` | `6.64:1` / `8.93:1` | PASS |
| **Kelas 2 (Songket Marun):** Terang / Gelap | `#9B1C2E` / `#F27986` | `#FAF6EE` / `#16110D` | `7.50:1` / `7.01:1` | PASS |
| **Kelas 3 (Mega Mendung Indigo):** Terang / Gelap | `#1B4D7A` / `#6BB0ED` | `#FAF6EE` / `#16110D` | `8.15:1` / `8.09:1` | PASS |
| **Kelas 4 (Tenun Zamrud):** Terang / Gelap | `#1B5E3F` / `#5CC492` | `#FAF6EE` / `#16110D` | `7.16:1` / `8.72:1` | PASS |
| **Kelas 5 (Tenun Lembayung):** Terang / Gelap | `#5C2D7A` / `#C294E8` | `#FAF6EE` / `#16110D` | `9.23:1` / `7.76:1` | PASS |

*Aturan teks di atas foto/poster (R-25):* Setiap teks yang diletakkan di atas poster atau foto panggung wajib memakai lapisan *scrim* gelap gradasi di belakang teks sehingga titik terterang di belakang huruf tetap >= `4.5:1`.

### 8.4 Alasan Satu Baris per Keputusan Visual Utama (`antislop` R-31)
- **Warna kanvas Krem Lontar & Hitam Kayu Panggung:** Menghadirkan rasa naskah budaya Indonesia dan suasana ruang teater sekaligus menjaga kontras teks > 16:1 di siang maupun malam hari.
- **Identitas 5 warna daerah per kelas:** Mewujudkan permintaan warna-warni khas Indonesia secara bermakna agar pengunjung langsung membedakan 5 karya kelas tanpa melanggar batas warna per layar.
- **Tipografi Serif Editorial (Display) + Sans Humanist (Body, misal Plus Jakarta Sans):** Serif memberi bobot sastra dan drama panggung pada judul lakon, sementara Plus Jakarta Sans memastikan form checkout, harga, dan kode booking terbaca tajam di layar HP.
- **Ornamen motif Nusantara sebagai pembatas & bingkai halus (bukan latar penuh):** Memperkuat karakter Nusantara tanpa mengganggu keterbacaan paragraf sinopsis atau form transaksi.
- **Kartu Poster vertikal rasio 2:3 dengan variasi penekanan:** Meniru etalase poster pertunjukan teater/bioskop sungguhan sehingga poster karya siswa menjadi titik fokus utama di layar.
- **Lazy-load facade untuk trailer YouTube/IG:** Menjaga kecepatan muat di jaringan seluler gedung sekolah dan mencegah lonjakan CLS/LCP.

### 8.5 Panduan Copywriting & Kualitas Interaksi
- **Bahasa Spesifik & Manusiawi (R-02, R-15, R-16):**
  - Dilarang memakai tanda em dash pada teks antarmuka.
  - Dilarang memakai CTA generik (`Explore`, `Learn More`, `Get Started`). Gunakan label konkret: `Pesan Tiket Pena Basanta`, `Lihat Sinopsis & Trailer`, `Unduh E-Ticket`, `Cek Status Booking`, `Konfirmasi Tukar Gelang`.
  - Dilarang memakai buzzword AI (`seamless`, `revolutionary`, `cutting-edge`, `next-level`).
- **Tiga State UI Wajib + Sold Out (R-27):** Setiap daftar poster, form lacak tiket, katalog tiket, dan tabel admin wajib menyediakan **Loading state** (kerangka/teks memuat yang jelas), **Empty state** (pesan informatif + tindakan berikutnya), **Error state** (penjelasan masalah dalam bahasa sederhana + tombol coba lagi), serta **Sold Out state** (tanda habis jelas + informasi opsi lain jika ada).
- **Aksesibilitas Keyboard & Sentuh (R-03, R-32, R-39, WAI-ARIA APG):**
  - Seluruh elemen aktif memakai elemen HTML semantik (`<button>`, `<a href>`, `<label for>`), menampilkan `cursor: pointer`, target sentuh minimal `44x44px`, dan indikator `:focus-visible` kontras >= 3:1 di mode terang maupun gelap.
  - Modal preview cepat di `/pesan` menerapkan *focus trap*, menutup dengan `Escape`, dan mengembalikan fokus ke tombol pemicu.
  - Tab filter 5 kelas / metode bayar mendukung panah kiri/kanan (`ArrowLeft`/`ArrowRight`), `Home`, dan `End`.
  - Input form di ponsel memiliki ruang gulir bawah yang cukup agar tidak tertutup keyboard virtual, dan teks dapat di-zoom hingga 200% tanpa terpotong.
- **Mekanisme Performa (R-40):** Setiap `<img>`, `<video>`, dan `<iframe>` memiliki `width`/`height` atau `aspect-ratio` eksplisit; gambar hero memakai `fetchpriority="high"` tanpa `loading="lazy"`; tidak ada skrip pihak ketiga *render-blocking* di `<head>`.

---

## 9. Spesifikasi Teknis, Skema Database, & Keamanan

### 9.1 Stack Teknis (Pendekatan A)
- **Framework Fullstack:** Next.js (App Router, TypeScript, Server Actions / Route Handlers).
- **Styling & UI:** Tailwind CSS + CSS Custom Properties (token tema Nusantara terkunci) + komponen aksesibel berbasis Radix UI / shadcn/ui.
- **Database & ORM:** PostgreSQL (Supabase atau Neon) dengan Prisma atau Drizzle ORM (mendukung transaksi atomik `SELECT ... FOR UPDATE`).
- **Storage Media:**
  - *Public Bucket* (CDN): Poster 5 kelas, logo, banner hero, foto dokumentasi arsip.
  - *Private Bucket* (Signed URL 5 menit): Foto bukti transfer manual pembeli.
- **Payment Gateway:** Midtrans (Snap / Core API QRIS & VA) atau Xendit (Invoice API).
- **Email Transaksional:** Resend atau Brevo (dengan fallback unduh mandiri di web).
- **Keamanan & Anti-Bot:** Cloudflare Turnstile + rate limiting berbasis IP/route (Upstash Redis atau middleware edge).

### 9.2 Skema Database Relasional (ERD)

```mermaid
erDiagram
    site_settings ||--o{ page_sections : "mengatur"
    shows ||--o{ show_sessions : "memiliki"
    ticket_products ||--o{ ticket_product_sessions : "mencakup"
    show_sessions ||--o{ ticket_product_sessions : "terhubung"
    ticket_products ||--o{ booking_orders : "dipesan"
    shows ||--o{ booking_orders : "dukungan_opsional"
    booking_orders ||--o{ payment_proofs : "bukti_manual"
    users ||--o{ audit_logs : "mencatat"
    users ||--o{ booking_orders : "verifikasi_atau_redeem"

    site_settings {
        uuid id PK
        string event_phase "TEASER | SALES | SHOWDAY | ARCHIVE"
        string theme_mode "LIGHT | DARK | USER_TOGGLE"
        jsonb theme_tokens "palet, motif, font terkunci WCAG"
        jsonb payment_config "toggle 3 jalur, cap onsite %, mdr_mode, rekening"
        jsonb event_meta "nama, tanggal, lokasi, kontak, og_image"
        timestamp updated_at
    }

    page_sections {
        uuid id PK
        string section_key UK "hero, about, posters, barometer, info, faq, archive"
        int sort_order
        boolean is_visible
        jsonb content_draft
        jsonb content_published
        timestamp updated_at
    }

    shows {
        uuid id PK
        string slug UK
        string class_name
        string title
        string tagline
        text synopsis_short
        text synopsis_full
        string poster_url
        string trailer_url
        jsonb cast_and_crew
        string region_theme_key "soga | songket | megamendung | zamrud | lembayung"
        string publish_state "TEASER_LOCKED | PUBLISHED"
        int sort_order
        jsonb archive_media
    }

    show_sessions {
        uuid id PK
        uuid show_id FK "nullable jika sesi All-Access gabungan"
        string session_name
        timestamp start_at
        int physical_capacity
        int booked_count
        int onsite_reserved_count
    }

    ticket_products {
        uuid id PK
        string name
        string sku_type "ALL_ACCESS | SINGLE_SHOW | BUNDLE"
        int price_idr
        int max_per_order "default 5"
        int product_quota "nullable ikut kapasitas sesi"
        int sold_count
        boolean is_active
        timestamp sales_start_at
        timestamp sales_end_at
    }

    ticket_product_sessions {
        uuid ticket_product_id FK
        uuid show_session_id FK
    }

    booking_orders {
        uuid id PK
        string booking_code UK "PB-XXXX-XXXX acak non-sekuensial"
        string access_token UK "token entropi tinggi untuk URL /tiket/token"
        uuid ticket_product_id FK
        uuid supported_show_id FK "nullable"
        jsonb entitlement_snapshot "freeze nama produk, harga, session_ids"
        string buyer_name "terkunci"
        string buyer_phone "format 62..."
        string buyer_email
        string buyer_category "SISWA | GURU | ORTU | ALUMNI | UMUM"
        int quantity "1 sampai 5"
        int subtotal_idr
        int fee_idr
        int total_idr
        string payment_method "PG_AUTO | MANUAL_TRANSFER | PAY_AT_SCHOOL"
        string status "PENDING_PG | PENDING_MANUAL | RESERVED_ONSITE | PAID | REDEEMED | CANCELLED | LATE_PAYMENT_NEEDS_REVIEW"
        string pg_reference UK "nullable"
        timestamp paid_at
        timestamp redeemed_at
        uuid approved_by FK
        uuid canceled_by FK
        uuid redeemed_by FK
        timestamp created_at
    }

    payment_proofs {
        uuid id PK
        uuid booking_order_id FK
        string private_object_path
        string file_sha256
        string review_status "PENDING | APPROVED | REJECTED"
        string review_note
        timestamp uploaded_at
    }

    users {
        uuid id PK
        string full_name
        string email UK
        string password_hash
        string role "SUPER_ADMIN | LOKET_STAFF"
        boolean is_active
    }

    audit_logs {
        uuid id PK
        uuid actor_id FK
        string action "APPROVE_PAYMENT | CANCEL_RESTOCK | REDEEM | UPDATE_CMS | SWITCH_PHASE"
        string entity_type
        uuid entity_id
        jsonb metadata_before
        jsonb metadata_after
        timestamp created_at
    }
```

*Tabel tambahan:* `teaser_subscribers (id, email, phone, created_at)` untuk menampung pendaftaran pengingat rilis tiket pada Fase 1.

### 9.3 Endpoint / Server Actions Inti

| Kelompok | Endpoint / Aksi | Fungsi & Pengaman |
|---|---|---|
| Publik | `GET /api/public/site-config`, `GET /api/public/shows`, `GET /api/public/tickets` | Membaca konfigurasi terpublikasi, daftar 5 pementasan, dan kuota tiket real-time (dengan cache singkat pada konten statis, tanpa cache pada angka stok). |
| Transaksi | `POST /api/bookings` | Validasi Turnstile + rate limit + batas 1 pesanan belum lunas per WA (untuk jalur Bayar di Sekolah) -> transaksi SQL atomik potong stok & cek cap -> buat order snapshot -> kembalikan invoice PG / instruksi transfer / e-ticket reservasi. |
| Bukti Manual | `POST /api/bookings/[code]/proof` | Verifikasi kepemilikan (token/4 digit WA), cek tipe/ukuran file, simpan ke *private bucket*, hitung `file_sha256` untuk deteksi duplikat. |
| Lacak Mandiri | `POST /api/bookings/lookup` | Rate limit ketat; cocokkan `booking_code` + (`4 digit terakhir WA` ATAU `email`) -> kembalikan detail & tautan `/tiket/[token]`. |
| Webhook PG | `POST /api/webhooks/payment` | Verifikasi signature kriptografi Midtrans/Xendit, idempoten; jika order sudah `CANCELLED`, set ke `LATE_PAYMENT_NEEDS_REVIEW` + catat log. |
| Loket | `GET /api/loket/search`, `POST /api/loket/redeem`, `POST /api/loket/pay-and-redeem` | Hanya role `LOKET_STAFF` / `SUPER_ADMIN`. Eksekusi pembaruan atomik (`redeemed_at IS NULL`) + catat `audit_logs`. |
| Admin CMS & Keuangan | `/api/admin/cms/*`, `/api/admin/shows/*`, `/api/admin/tickets/*`, `/api/admin/orders/[id]/approve`, `/api/admin/orders/[id]/cancel-restock`, `/api/admin/export/loket-csv` | Hanya role `SUPER_ADMIN`. Setiap mutasi keuangan/stok/CMS menulis baris baru ke `audit_logs`. |

### 9.4 Keamanan, Privasi, & Retensi Data
1. **Anti-IDOR & Anti-Enumerasi:** Kode booking menggunakan generator acak aman 8 karakter alfanumerik bebas huruf ambigu (`0/O`, `1/I/L`), contoh `PB-8K4M-9X2Q`. URL akses langsung memakai `access_token` 128-bit acak.
2. **Privasi Bukti Transfer & PII:** Foto bukti transfer tidak pernah diletakkan di URL publik; Super Admin hanya melihatnya melalui *signed URL* sementara (5 menit).
3. **Jadwal Hapus Otomatis (H+30 Pasca-Acara):** Setelah Fase 4 (Arsip) berjalan 30 hari, Super Admin menjalankan tombol (atau cron terjadwal) **Pembersihan Data Pribadi** yang menghapus seluruh file di *private bucket* bukti transfer serta menganonimkan kolom `buyer_phone` dan `buyer_email` sambil mempertahankan agregat angka penjualan untuk laporan panitia.
4. **Sanitasi CMS:** Seluruh input teks CMS disanitasi (tanpa raw HTML/script injection) dan URL trailer YouTube/Instagram hanya mengizinkan domain resmi (`youtube.com`, `youtu.be`, `instagram.com`).

### 9.5 Profil Skala Infrastruktur (Diputuskan di Akhir)

| Aspek | Profil 1: Hemat / Skala Sekolah (200 sampai 1.000 Penonton) | Profil 2: Skala Besar (> 1.000 Penonton / War Tiket Serentak) |
|---|---|---|
| Hosting Web | Vercel Hobby/Pro (SSR/ISR + CDN) | Vercel Pro (concurrency & fungsi serverless lebih tinggi) |
| Database | Supabase / Neon Free-to-Starter dengan connection pooler (PgBouncer) | Supabase Pro / Neon Scale (dedicated pool & peningkatan koneksi serentak) |
| Rate Limit | Upstash Redis Free Tier | Upstash Redis Pay-as-you-go |
| Email | Resend / Brevo Free Tier (cukup bila penyebaran pembelian merata; unduh web tetap utama) | Resend / Brevo berbayar (kuota harian tinggi) |
| Payment Gateway | Midtrans / Xendit (hanya bayar biaya MDR per transaksi sukses) | Sama (dengan pengaturan MDR dibebankan ke pembeli) |

---

## 10. Rencana Rilis Bertahap, Acceptance Criteria, & Ruang Keputusan Builder

### 10.1 Urutan Rilis (Menyesuaikan Siklus Acara)
- **Tahap 0 (Hari-1, Paralel):** Pendaftaran dan proses KYC akun Payment Gateway (Midtrans/Xendit) serta pengumpulan aset `[REAL DATA]` awal dari panitia.
- **Tahap 1 (Fase Teaser Live):** Fondasi DB, autentikasi 2 role, Landing Page Nusantara (Fase 1), Halaman Detail 5 Pementasan, Structured CMS + Theme & Section Manager, form pengingat rilis tiket.
- **Tahap 2 (Mesin Tiket & Fase Penjualan):** Model data tiket fleksibel, Halaman Khusus `/pesan` (termasuk Modal Preview Cepat), Guest Checkout (draft `localStorage` + Turnstile), 3 jalur bayar atomik, `/lacak` + `/tiket/[token]` (unduh E-Ticket & Kartu IG Story 9:16), antrean verifikasi transfer + Cancel & Restock + Audit Log.
- **Tahap 3 (Kesiapan Hari-H):** Panel `/loket` ultra-ringan (pencarian Kode + Nama, QR shortcut, terima bayar di tempat, anti double-redeem), Export CSV terpecah per alfabet (A-M / N-Z), Mode Fase 3 (Rundown Live & Digital Playbill), simulasi beban & uji klik menyeluruh di HP Android/iOS.
- **Tahap 4 (Pasca-Acara):** Switch ke Fase 4 (Galeri & Arsip 5 Kelas) dan eksekusi pembersihan data PII + bukti transfer H+30.

### 10.2 Kriteria Penerimaan Kritis (Acceptance Criteria)
1. **Jalur Terpisah Terverifikasi:** Dari Landing Page, pengunjung bisa menuju `/pesan` langsung dari menu, ATAU scroll ke bawah melihat 5 poster lalu klik poster menuju `/pementasan/[slug]` yang memuat poster, sinopsis lengkap, dan trailer sebelum lanjut ke `/pesan`.
2. **Stok Atomik 3 Jalur:** Simulasi 20 permintaan serentak pada 5 sisa tiket terakhir lintas jalur PG, Manual Transfer, dan Bayar di Sekolah menghasilkan tepat 5 pesanan terkonfirmasi dan 15 penolakan ramah tanpa angka stok negatif.
3. **Cancel & Restock + Late Settlement:** Membatalkan pesanan `RESERVED_ONSITE` mengembalikan stok secara atomik; jika webhook PG terlambat masuk untuk order yang sudah `CANCELLED`, status berubah menjadi `LATE_PAYMENT_NEEDS_REVIEW` tanpa mengubah stok menjadi minus.
4. **Anti Double-Redeem Loket:** Dua petugas loket menekan tombol `Tukar Gelang` pada kode booking `PAID` yang sama secara bersamaan; hanya 1 permintaan berhasil (`REDEEMED`) dan permintaan kedua mendapat peringatan status sudah ditukar lengkap dengan nama petugas pertama.
5. **Admin CMS Aman Mobile & WCAG:** Mengubah urutan section, menyembunyikan section, mengganti teks, mengganti skema tiket, dan mengganti preset warna Nusantara di Admin langsung tercermin di halaman depan setelah `Publish` tanpa *horizontal overflow* pada lebar layar `360px` dan seluruh pasangan warna tetap lulus WCAG AA.
6. **Keamanan & Privasi:** URL bukti transfer tidak bisa diakses tanpa sesi Super Admin (HTTP 401/403), pencarian `/lacak` gagal bila hanya bermodal Kode Booking tanpa kecocokan 4 digit terakhir WA/Email, dan setiap aksi ACC/Cancel/Redeem tercatat di `audit_logs`.

### 10.3 Bagian yang Diserahkan ke Builder (*Left to the Builder*)
Tim pengembang bebas menentukan detail implementasi teknis berikut selama memenuhi kontrak dan kriteria di atas:
- Pemilihan ORM (Prisma vs Drizzle) dan library autentikasi (Auth.js / Supabase Auth / Lucia).
- Pemilihan vendor Payment Gateway antara Midtrans atau Xendit berdasarkan kelengkapan dokumen KYC sekolah yang paling cepat disetujui.
- Library render sisi klien untuk unduhan E-Ticket (PNG/PDF) dan Kartu "Aku Hadir" 9:16 (HTML5 Canvas / `html-to-image` / `pdf-lib`).
- Detail struktur folder kode Next.js, skema migrasi, dan konfigurasi CI/CD.

### 10.4 Daftar Aset `[REAL DATA]` yang Disiapkan Panitia di Akhir
Sebelum peluncuran publik, Super Admin perlu menginput data asli berikut ke Panel Admin:
- Nama resmi sekolah, logo Pena Basanta, kontak resmi panitia (WA, Email, Instagram), serta rekening bank tujuan transfer manual.
- Tanggal, jam *open gate*, alamat lengkap gedung/aula, dan tautan Google Maps.
- Total kapasitas kursi, harga tiket awal, aturan cap kuota Bayar di Sekolah, dan pilihan pembebanan biaya MDR.
- Data lengkap 5 pementasan kelas (nama 5 kelas, judul teater, poster resolusi tinggi, tautan trailer YouTube/IG, sinopsis singkat & penuh, daftar pemeran/sutradara/kru, jadwal tampil).

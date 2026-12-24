import { asc, count, eq } from "drizzle-orm";
import type { AppDatabase } from "./index";
import {
  pageSections,
  showSessions,
  shows,
  siteSettings,
  ticketProductSessions,
  ticketProducts,
  users,
} from "./schema";
import { hashPassword } from "@/lib/security/crypto";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import type {
  EventMeta,
  PaymentConfig,
  RegionThemeKey,
  SectionContent,
  ThemeTokens,
} from "@/types/domain";

const DEFAULT_THEME_TOKENS: ThemeTokens = {
  palette_preset: "lontar_songket",
  motif: "parang",
  motif_intensity: "subtle",
  font_pair: "playfair_jakarta",
};

const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  pg_auto_enabled: true,
  manual_transfer_enabled: true,
  pay_at_school_enabled: true,
  onsite_cap_percent: 25,
  mdr_mode: "BUYER_PAYS",
  mdr_percent: 1.5,
  mdr_fixed_idr: 1500,
  unique_code_enabled: true,
  bank_name: "[REAL DATA - Nama Bank Panitia]",
  bank_account_number: "[REAL DATA - Nomor Rekening Diatur di Admin]",
  bank_account_holder: "[REAL DATA - Nama Pemilik Rekening Panitia]",
  pay_at_school_info:
    "Pembayaran langsung dilayani di meja panitia kelas 11 pada jam istirahat sekolah atau di loket pengambilan tiket pada Hari-H sebelum open gate.",
  show_barometer: true,
  archive_started_at: null,
  pii_purged_at: null,
};

const DEFAULT_EVENT_META: EventMeta = {
  event_name: "Pena Basanta",
  school_name: "[REAL DATA - Nama Sekolah Diatur di Admin]",
  tagline: "Festival lima pementasan teater siswa kelas 11 dari lima kelas dalam satu panggung Nusantara.",
  event_date_label: "[REAL DATA - Tanggal Acara Diatur di Admin]",
  event_date_iso: "2027-02-20T09:00:00+07:00",
  ticket_release_iso: "2027-01-15T10:00:00+07:00",
  open_gate_label: "[REAL DATA - Jam Open Gate Diatur di Admin]",
  venue_name: "[REAL DATA - Nama Gedung / Aula Diatur di Admin]",
  venue_address: "[REAL DATA - Alamat Lengkap Lokasi Acara Diatur di Admin]",
  maps_url: "https://maps.google.com/?q=Indonesia",
  contact_wa: "6280000000000",
  contact_email: "panitia@penabasanta.sch.id",
  contact_ig: "@penabasanta",
  logo_url: "",
  hero_image_url: "/artwork/hero-stage.svg",
  og_image_url: "/artwork/hero-stage.svg",
};

const DEFAULT_SECTIONS: Array<{
  sectionKey: string;
  sortOrder: number;
  isVisible: boolean;
  content: SectionContent;
}> = [
  {
    sectionKey: "hero",
    sortOrder: 1,
    isVisible: true,
    content: {
      heading: "Pena Basanta",
      subheading:
        "Lima kelas 11 membawa lima pementasan teater asli ke satu panggung Nusantara. Tonton cuplikan karya tiap kelas, lalu pesan tiket kursi bebas tanpa membuat akun.",
      primary_cta_label: "Pesan Tiket Pena Basanta",
      primary_cta_href: "/pesan",
      secondary_cta_label: "Lihat 5 Pementasan",
      secondary_cta_href: "/#pementasan",
    },
  },
  {
    sectionKey: "about",
    sortOrder: 2,
    isVisible: true,
    content: {
      heading: "Lima kelas, lima naskah, satu festival teater",
      subheading:
        "Setiap kelas 11 mementaskan satu lakon teater penuh yang dirancang, disutradarai, dan dimainkan langsung oleh siswa.",
      scheme_note: "",
      primary_cta_label: "Pesan Tiket Pena Basanta",
      primary_cta_href: "/pesan",
      secondary_cta_label: "",
      secondary_cta_href: "/#etalase-pementasan",
      banner_image_url: "",
      secondary_heading: "Ruang apresiasi karya teater siswa kelas 11",
      body: "Penonton dari warga sekolah, orang tua, alumni, hingga masyarakat umum dapat memilih untuk mengenal setiap lakon lewat poster, sinopsis, dan trailer terlebih dahulu, atau langsung menuju halaman pemesanan tiket. Tiket yang sudah lunas ditukar menjadi gelang masuk di loket pada Hari-H.",
      highlights: [
        {
          title: "Penukaran gelang berbasis kode booking",
          description:
            "Tidak perlu membuat akun. Simpan E-Ticket di ponsel, lalu tunjukkan Kode Booking dan Nama Pemesan di loket Hari-H.",
        },
        {
          title: "Tiga pilihan metode pembayaran",
          description:
            "Bayar otomatis (QRIS, Virtual Account, E-Wallet), transfer bank manual dengan unggah bukti, atau pesan sekarang dan bayar di sekolah selama kuota jalur tersedia.",
        },
      ],
    },
  },
  {
    sectionKey: "posters",
    sortOrder: 3,
    isVisible: true,
    content: {
      heading: "Etalase 5 pementasan kelas 11",
      subheading:
        "Klik salah satu poster untuk membaca sinopsis lengkap, menonton trailer, dan melihat susunan pemeran serta jadwal tampil.",
    },
  },
  {
    sectionKey: "barometer",
    sortOrder: 4,
    isVisible: true,
    content: {
      heading: "Barometer dukungan 5 kelas",
      subheading:
        "Hanya menghitung tiket berstatus lunas atau sudah tukar gelang agar angka tetap jujur dan bebas pesanan fiktif.",
    },
  },
  {
    sectionKey: "info",
    sortOrder: 5,
    isVisible: true,
    content: {
      heading: "Informasi Hari-H, lokasi, dan aturan ruang teater",
      subheading:
        "Perhatikan jadwal buka loket dan tata tertib gedung agar antrean penukaran gelang berjalan tertib.",
      loket_a_note:
        "Tunjukkan Kode Booking dan Nama Pemesan di loket pada Hari-H untuk pengambilan tiket dan penukaran gelang masuk. Pelunasan reservasi Bayar di Sekolah serta bantuan kendala pesanan juga dilayani langsung di loket panitia sebelum open gate.",
      loket_b_note: "",
      rundown: [
        { time: "[REAL DATA - Jam 1]", activity: "Buka loket pengambilan tiket & penukaran gelang" },
        { time: "[REAL DATA - Jam 2]", activity: "Open gate ruang pertunjukan dan pembukaan acara" },
        { time: "[REAL DATA - Jam 3]", activity: "Rangkaian 5 pementasan teater kelas 11" },
        { time: "[REAL DATA - Jam 4]", activity: "Penutupan dan apresiasi pementasan" },
      ],
      rules: [
        {
          title: "Tukar gelang wajib sekaligus per kode booking",
          detail:
            "Jika satu kode booking berisi 2 sampai 5 tiket, seluruh anggota rombongan mengambil gelang bersamaan pada satu waktu (tidak bisa diambil sebagian).",
        },
        {
          title: "Nama pemesan terkunci dan tiket non-refundable",
          detail:
            "Pastikan nama lengkap pemesan ditulis benar saat checkout karena nama tidak dapat diubah setelah pesanan terbuat dan tiket tidak dapat dikembalikan.",
        },
        {
          title: "Batas keterlambatan dan jeda antar pementasan",
          detail:
            "Pintu ruang teater ditutup saat lampu panggung padam. Penonton yang terlambat dipersilakan masuk saat pergantian sesi pementasan.",
        },
        {
          title: "Akses prioritas orang tua, lansia, dan disabilitas",
          detail:
            "Panitia menyediakan jalur masuk dan baris kursi prioritas di area yang mudah dijangkau. Sampaikan kepada petugas loket saat tiba.",
        },
      ],
    },
  },
  {
    sectionKey: "faq",
    sortOrder: 6,
    isVisible: true,
    content: {
      heading: "Pertanyaan yang sering diajukan",
      subheading: "Jawaban praktis mengenai pemesanan tiket, pembayaran, dan penukaran gelang Pena Basanta.",
      faqs: [
        {
          question: "Bagaimana cara menukar E-Ticket menjadi gelang masuk di Hari-H?",
          answer:
            "Tunjukkan Kode Booking (format PB-XXXX-XXXX) beserta Nama Pemesan ke petugas saat pengambilan tiket di loket. Anda juga dapat memperlihatkan QR shortcut pada E-Ticket agar petugas lebih cepat menemukan pesanan Anda. Seluruh tiket dalam satu kode booking wajib ditukar sekaligus.",
        },
        {
          question: "Apa bedanya pembayaran otomatis, transfer manual, dan bayar di sekolah?",
          answer:
            "Pembayaran otomatis (QRIS/VA/E-Wallet) langsung melunaskan tiket begitu transaksi berhasil. Transfer manual membutuhkan unggahan bukti transfer dan konfirmasi dari panitia. Jalur bayar di sekolah mengunci kuota selama kuota jalur tersebut masih tersedia, lalu dilunasi langsung ke panitia sekolah atau di loket sebelum acara.",
        },
        {
          question: "Berapa batas tiket per pemesanan dan bagaimana jika datang berombongan?",
          answer:
            "Satu transaksi dapat memesan minimal 1 dan maksimal 5 tiket. Karena penukaran gelang wajib sekaligus per kode booking, pastikan rombongan tiba bersamaan di loket atau buat pesanan terpisah bila jadwal kedatangan berbeda.",
        },
        {
          question: "Apakah tiket bisa dibatalkan, di-refund, atau diganti namanya?",
          answer:
            "Seluruh tiket yang sudah lunas bersifat non-refundable dan nama pemesan terkunci sesuai isian checkout. Periksa ulang nama lengkap, nomor WhatsApp, dan email sebelum menyelesaikan pemesanan.",
        },
        {
          question: "Bagaimana jika saya lupa Kode Booking atau belum menerima email?",
          answer:
            "Buka halaman Cek Tiket (/lacak) lalu masukkan Kode Booking beserta 4 digit terakhir nomor WhatsApp atau alamat email Anda. Jika lupa Kode Booking, hubungi kontak resmi panitia agar admin dapat mengirim ulang tautan E-Ticket Anda.",
        },
      ],
    },
  },
  {
    sectionKey: "teaser_reminder",
    sortOrder: 7,
    isVisible: true,
    content: {
      heading: "Daftarkan pengingat rilis tiket",
      subheading:
        "Tinggalkan alamat email atau nomor WhatsApp Anda agar panitia dapat memberi kabar saat penjualan tiket Pena Basanta resmi dibuka.",
    },
  },
  {
    sectionKey: "archive",
    sortOrder: 8,
    isVisible: true,
    content: {
      heading: "Arsip digital Pena Basanta",
      subheading:
        "Dokumentasi lima karya pementasan kelas 11 yang telah tampil di panggung Pena Basanta.",
      archive_summary_note:
        "Terima kasih kepada seluruh penonton, orang tua, guru, alumni, dan kru produksi yang telah hadir menyaksikan lima pementasan Pena Basanta.",
    },
  },
];

const DEFAULT_SHOWS: Array<{
  slug: string;
  className: string;
  title: string;
  tagline: string;
  synopsisShort: string;
  synopsisFull: string;
  posterUrl: string;
  regionThemeKey: RegionThemeKey;
  sortOrder: number;
}> = [
  {
    slug: "kelas-11-a",
    className: "[REAL DATA - Kelas 11-A]",
    title: "[REAL DATA - Judul Pementasan Kelas 1]",
    tagline: "Identitas motif Batik Parang Soga. Edit judul, sinopsis, poster, dan trailer di Panel Admin.",
    synopsisShort:
      "[REAL DATA - Sinopsis singkat pementasan kelas 1 untuk modal preview cepat di halaman pemesanan tiket. Diatur di Panel Admin.]",
    synopsisFull:
      "[REAL DATA - Sinopsis lengkap pementasan kelas 1. Ceritakan latar waktu, konflik utama, dan benang merah kisah yang dibawakan siswa di panggung Pena Basanta melalui menu Editor 5 Pementasan di Panel Admin.]",
    posterUrl: "/artwork/poster-soga.svg",
    regionThemeKey: "soga",
    sortOrder: 1,
  },
  {
    slug: "kelas-11-b",
    className: "[REAL DATA - Kelas 11-B]",
    title: "[REAL DATA - Judul Pementasan Kelas 2]",
    tagline: "Identitas motif Songket Marun. Edit judul, sinopsis, poster, dan trailer di Panel Admin.",
    synopsisShort:
      "[REAL DATA - Sinopsis singkat pementasan kelas 2 untuk modal preview cepat di halaman pemesanan tiket. Diatur di Panel Admin.]",
    synopsisFull:
      "[REAL DATA - Sinopsis lengkap pementasan kelas 2. Ceritakan latar cerita, karakter utama, dan suasana pementasan melalui menu Editor 5 Pementasan di Panel Admin.]",
    posterUrl: "/artwork/poster-songket.svg",
    regionThemeKey: "songket",
    sortOrder: 2,
  },
  {
    slug: "kelas-11-c",
    className: "[REAL DATA - Kelas 11-C]",
    title: "[REAL DATA - Judul Pementasan Kelas 3]",
    tagline: "Identitas motif Mega Mendung Indigo. Edit judul, sinopsis, poster, dan trailer di Panel Admin.",
    synopsisShort:
      "[REAL DATA - Sinopsis singkat pementasan kelas 3 untuk modal preview cepat di halaman pemesanan tiket. Diatur di Panel Admin.]",
    synopsisFull:
      "[REAL DATA - Sinopsis lengkap pementasan kelas 3. Masukkan sinopsis utuh, durasi tampil, dan susunan pemain di Panel Admin.]",
    posterUrl: "/artwork/poster-megamendung.svg",
    regionThemeKey: "megamendung",
    sortOrder: 3,
  },
  {
    slug: "kelas-11-d",
    className: "[REAL DATA - Kelas 11-D]",
    title: "[REAL DATA - Judul Pementasan Kelas 4]",
    tagline: "Identitas motif Tenun Zamrud. Edit judul, sinopsis, poster, dan trailer di Panel Admin.",
    synopsisShort:
      "[REAL DATA - Sinopsis singkat pementasan kelas 4 untuk modal preview cepat di halaman pemesanan tiket. Diatur di Panel Admin.]",
    synopsisFull:
      "[REAL DATA - Sinopsis lengkap pementasan kelas 4. Masukkan latar budaya dan kisah pementasan melalui Panel Admin.]",
    posterUrl: "/artwork/poster-zamrud.svg",
    regionThemeKey: "zamrud",
    sortOrder: 4,
  },
  {
    slug: "kelas-11-e",
    className: "[REAL DATA - Kelas 11-E]",
    title: "[REAL DATA - Judul Pementasan Kelas 5]",
    tagline: "Identitas motif Tenun Lembayung. Edit judul, sinopsis, poster, dan trailer di Panel Admin.",
    synopsisShort:
      "[REAL DATA - Sinopsis singkat pementasan kelas 5 untuk modal preview cepat di halaman pemesanan tiket. Diatur di Panel Admin.]",
    synopsisFull:
      "[REAL DATA - Sinopsis lengkap pementasan kelas 5. Lengkapi sinopsis, tautan trailer YouTube atau Instagram, dan daftar kru di Panel Admin.]",
    posterUrl: "/artwork/poster-lembayung.svg",
    regionThemeKey: "lembayung",
    sortOrder: 5,
  },
];

export async function ensureSeeded(db: AppDatabase): Promise<void> {
  const existingShows = await db.select({ total: count() }).from(shows);
  if ((existingShows[0]?.total ?? 0) === 0) {
    await db.insert(shows).values(
      DEFAULT_SHOWS.map((show) => ({
        slug: show.slug,
        className: show.className,
        title: show.title,
        tagline: show.tagline,
        synopsisShort: show.synopsisShort,
        synopsisFull: show.synopsisFull,
        posterUrl: show.posterUrl,
        trailerUrl: "",
        scheduleLabel: `[REAL DATA - Urutan Tampil #${show.sortOrder}]`,
        durationLabel: "[REAL DATA - Durasi diatur di Admin]",
        ageGuidance: "Semua Umur",
        castAndCrew: [
          { role: "Sutradara", name: "[REAL DATA - Nama Sutradara]" },
          { role: "Penulis Naskah", name: "[REAL DATA - Nama Penulis Naskah]" },
          { role: "Pimpinan Produksi", name: "[REAL DATA - Nama Pimpro]" },
        ],
        regionThemeKey: show.regionThemeKey,
        publishState: "PUBLISHED" as const,
        sortOrder: show.sortOrder,
        archiveMedia: { photos: [], recording_url: "" },
      }))
    );
  }

  const seededShows = await db.select().from(shows).orderBy(asc(shows.sortOrder));
  const showRefs = seededShows.map((s) => ({ id: s.id, className: s.className, title: s.title }));

  const existingSettings = await db.select({ total: count() }).from(siteSettings);
  if ((existingSettings[0]?.total ?? 0) === 0) {
    await db.insert(siteSettings).values({
      eventPhase: "SALES",
      themeMode: "USER_TOGGLE",
      themeTokens: DEFAULT_THEME_TOKENS,
      paymentConfig: normalizePaymentConfig(DEFAULT_PAYMENT_CONFIG, showRefs),
      eventMeta: DEFAULT_EVENT_META,
    });
  } else {
    // Backfill default 3+2 narahubung & QRIS config on existing DB rows without overwriting admin edits
    const [current] = await db.select().from(siteSettings).limit(1);
    if (current && (!current.paymentConfig.qris_config || !current.paymentConfig.manual_transfer_contacts)) {
      await db
        .update(siteSettings)
        .set({
          paymentConfig: normalizePaymentConfig(current.paymentConfig, showRefs),
        })
        .where(eq(siteSettings.id, current.id));
    }
  }

  const existingSections = await db.select({ total: count() }).from(pageSections);
  if ((existingSections[0]?.total ?? 0) === 0) {
    await db.insert(pageSections).values(
      DEFAULT_SECTIONS.map((s) => ({
        sectionKey: s.sectionKey,
        sortOrder: s.sortOrder,
        isVisible: s.isVisible,
        contentDraft: s.content,
        contentPublished: s.content,
      }))
    );
  }

  const existingSessions = await db.select({ total: count() }).from(showSessions);
  if ((existingSessions[0]?.total ?? 0) === 0) {
    const [mainSession] = await db
      .insert(showSessions)
      .values({
        showId: null,
        sessionName: "Rangkaian 5 Pementasan Pena Basanta (Kursi Bebas)",
        physicalCapacity: 250,
        bookedCount: 0,
        onsiteReservedCount: 0,
      })
      .returning();

    const [defaultTicket] = await db
      .insert(ticketProducts)
      .values({
        name: "Tiket Reguler Pena Basanta (Kursi Bebas)",
        description:
          "Berlaku untuk seluruh rangkaian 5 pementasan kelas 11 dengan kursi bebas (harga dan kuota awal dapat diubah kapan saja di Panel Admin).",
        skuType: "ALL_ACCESS",
        priceIdr: 35000,
        maxPerOrder: 5,
        productQuota: null,
        soldCount: 0,
        isActive: true,
      })
      .returning();

    if (mainSession && defaultTicket) {
      await db.insert(ticketProductSessions).values({
        ticketProductId: defaultTicket.id,
        showSessionId: mainSession.id,
      });
    }
  }

  const existingUsers = await db.select({ total: count() }).from(users);
  if ((existingUsers[0]?.total ?? 0) === 0) {
    const adminEmail = (process.env.ADMIN_SEED_EMAIL ?? "admin@penabasanta.sch.id").toLowerCase();
    const adminPassword = process.env.ADMIN_SEED_PASSWORD ?? "PenbasAdmin!2026";
    const loketEmail = (process.env.LOKET_SEED_EMAIL ?? "loket1@penabasanta.sch.id").toLowerCase();
    const loketPassword = process.env.LOKET_SEED_PASSWORD ?? "PenbasLoket!2026";

    await db.insert(users).values([
      {
        fullName: "Super Admin Panitia Inti",
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        role: "SUPER_ADMIN",
        isActive: true,
      },
      {
        fullName: "Petugas Loket Panitia",
        email: loketEmail,
        passwordHash: hashPassword(loketPassword),
        role: "LOKET_STAFF",
        isActive: true,
      },
    ]);
  }
}

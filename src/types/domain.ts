export type EventPhase = "TEASER" | "SALES" | "SHOWDAY" | "ARCHIVE";
export type ThemeMode = "LIGHT" | "DARK" | "USER_TOGGLE";
export type MotifPattern = "parang" | "songket" | "megamendung" | "tenun_ikat" | "none";
export type MotifIntensity = "subtle" | "medium";
export type FontPairKey = "playfair_jakarta" | "cormorant_jakarta" | "fraunces_jakarta";
export type PalettePresetKey = "lontar_songket" | "keraton_soga" | "pesisir_indigo" | "rimba_zamrud";
export type RegionThemeKey = "soga" | "songket" | "megamendung" | "zamrud" | "lembayung";
export type ShowPublishState = "TEASER_LOCKED" | "PUBLISHED";
export type SkuType = "ALL_ACCESS" | "SINGLE_SHOW" | "BUNDLE";
export type BuyerCategory = "SISWA" | "GURU" | "ORTU" | "ALUMNI" | "UMUM";
export type PaymentMethod = "PG_AUTO" | "MANUAL_TRANSFER" | "PAY_AT_SCHOOL";
export type OrderStatus =
  | "PENDING_PG"
  | "PENDING_MANUAL"
  | "RESERVED_ONSITE"
  | "PAID"
  | "REDEEMED"
  | "CANCELLED"
  | "LATE_PAYMENT_NEEDS_REVIEW";
export type ProofReviewStatus = "PENDING" | "APPROVED" | "REJECTED";
export type UserRole = "SUPER_ADMIN" | "LOKET_STAFF";
export type MdrMode = "BUYER_PAYS" | "ORGANIZER_PAYS";
export type QrisProviderId = "MAYAR" | "QRIS_DYNAMIC" | "QRIS_STATIC";
export type AntiBotMode = "AUTO" | "CLOUDFLARE_TURNSTILE" | "BUILTIN_CHALLENGE";

export interface BankAccountItem {
  id: string;
  bank_name: string;
  account_number: string;
  account_holder: string;
  note?: string;
  is_active: boolean;
}

export interface ManualTransferContact {
  id: string;
  name: string;
  role_label: string;
  whatsapp: string;
  assigned_show_ids: string[];
  is_default: boolean;
  is_active: boolean;
  note?: string;
}

export interface QrisConfig {
  providers_order: QrisProviderId[];
  auto_failover_enabled: boolean;
  allow_manual_switch: boolean;
  // Auto-Verifikasi #1: Mayar.id (Akun Perorangan KTP, Tanpa PT/CV, Sandbox gratis di mayar.io)
  mayar_enabled?: boolean;
  mayar_is_production?: boolean;
  mayar_api_key?: string;
  // Direct QRIS Dinamis EMVCo (nominal terkunci otomatis di QR)
  qris_dynamic_enabled: boolean;
  qris_static_payload?: string;
  qris_merchant_name?: string;
  qris_merchant_city?: string;
  qris_nmid?: string;
  // Auto-Verifikasi #2: Notifikasi HP Android (0% biaya, semua QRIS pribadi/sekolah)
  qris_auto_mutasi_enabled?: boolean;
  qris_mutasi_secret?: string;
  qris_unique_code_enabled?: boolean;
  // Direct QRIS Statis Gambar (Cadangan)
  qris_static_enabled: boolean;
  qris_static_image_url?: string;
  qris_instructions?: string;
  // Safe public indicators (populated by sanitizer)
  mayar_configured?: boolean;
  qris_dynamic_ready?: boolean;
  qris_static_ready?: boolean;
  qris_auto_mutasi_ready?: boolean;
}

export interface AntiBotConfig {
  enabled: boolean;
  mode: AntiBotMode;
  turnstile_site_key?: string;
  turnstile_secret_key?: string;
  challenge_difficulty: number;
  // Safe public indicator
  turnstile_configured?: boolean;
}

export interface ThemeTokens {
  palette_preset: PalettePresetKey;
  motif: MotifPattern;
  motif_intensity: MotifIntensity;
  font_pair: FontPairKey;
  custom_light_bg?: string;
  custom_light_text?: string;
  custom_light_accent?: string;
  custom_light_cta_bg?: string;
  custom_light_cta_text?: string;
  custom_dark_bg?: string;
  custom_dark_text?: string;
  custom_dark_accent?: string;
  custom_dark_cta_bg?: string;
  custom_dark_cta_text?: string;
}

export interface PaymentConfig {
  pg_auto_enabled: boolean;
  manual_transfer_enabled: boolean;
  pay_at_school_enabled: boolean;
  default_payment_method?: PaymentMethod;
  checkout_payment_note?: string;
  qris_expiry_minutes?: number;
  manual_transfer_deadline_hours?: number;
  manual_transfer_instructions?: string;
  onsite_cap_percent: number;
  onsite_max_unpaid_per_wa?: number;
  onsite_deadline_note?: string;
  mdr_mode: MdrMode;
  mdr_percent: number;
  mdr_fixed_idr: number;
  unique_code_enabled: boolean;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  bank_accounts?: BankAccountItem[];
  manual_transfer_contacts?: ManualTransferContact[];
  qris_config?: QrisConfig;
  antibot_config?: AntiBotConfig;
  pay_at_school_info: string;
  show_barometer: boolean;
  archive_started_at: string | null;
  pii_purged_at: string | null;
}

export interface EventMeta {
  event_name: string;
  school_name: string;
  tagline: string;
  event_date_label: string;
  event_date_iso: string;
  ticket_release_iso: string;
  open_gate_label: string;
  venue_name: string;
  venue_address: string;
  maps_url: string;
  contact_wa: string;
  contact_email: string;
  contact_ig: string;
  logo_url: string;
  hero_image_url: string;
  og_image_url: string;
}

export interface CastCrewMember {
  role: string;
  name: string;
}

export interface ArchivePhoto {
  url: string;
  caption: string;
}

export interface ArchiveMedia {
  photos: ArchivePhoto[];
  recording_url: string;
}

export interface EntitlementSnapshot {
  product_name: string;
  sku_type: SkuType;
  unit_price_idr: number;
  mdr_mode: MdrMode;
  session_ids: string[];
  session_names: string[];
  rules_version: string;
  selected_show_id?: string | null;
  selected_class_name?: string | null;
  selected_show_title?: string | null;
  qris_provider?: QrisProviderId;
  qris_payload?: string;
  qris_auto_verify?: boolean;
  mayar_invoice_id?: string;
}

export interface SectionContent {
  heading: string;
  subheading?: string;
  body?: string;
  scheme_note?: string;
  teaser_note?: string;
  secondary_heading?: string;
  banner_image_url?: string;
  countdown_label?: string;
  countdown_expired_text?: string;
  teaser_cta_label?: string;
  teaser_secondary_cta_label?: string;
  showday_badge_text?: string;
  archive_cta_label?: string;
  primary_cta_label?: string;
  primary_cta_href?: string;
  secondary_cta_label?: string;
  secondary_cta_href?: string;
  highlights?: Array<{ title: string; description: string }>;
  rules?: Array<{ title: string; detail: string }>;
  rundown?: Array<{ time: string; activity: string }>;
  faqs?: Array<{ question: string; answer: string }>;
  loket_title?: string;
  loket_a_note?: string;
  loket_b_note?: string;
  rundown_title?: string;
  rules_title?: string;
  archive_summary_note?: string;
  archive_video_url?: string;
  archive_photos?: ArchivePhoto[];
}

export interface RegionThemeSpec {
  key: RegionThemeKey;
  label: string;
  motifName: string;
  motifPattern: MotifPattern;
  lightAccent: string;
  lightSurface: string;
  darkAccent: string;
  darkSurface: string;
}

export const REGION_THEMES: Record<RegionThemeKey, RegionThemeSpec> = {
  soga: {
    key: "soga",
    label: "Aksen Cokelat Soga (Bingkai UI)",
    motifName: "Aksen Soga",
    motifPattern: "parang",
    lightAccent: "#7A4E1D",
    lightSurface: "#F3E8D8",
    darkAccent: "#E3A857",
    darkSurface: "#261C12",
  },
  songket: {
    key: "songket",
    label: "Aksen Merah Marun (Bingkai UI)",
    motifName: "Aksen Marun",
    motifPattern: "songket",
    lightAccent: "#9B1C2E",
    lightSurface: "#F7E6E8",
    darkAccent: "#F27986",
    darkSurface: "#291418",
  },
  megamendung: {
    key: "megamendung",
    label: "Aksen Biru Indigo (Bingkai UI)",
    motifName: "Aksen Indigo",
    motifPattern: "megamendung",
    lightAccent: "#1B4D7A",
    lightSurface: "#E4EEF7",
    darkAccent: "#6BB0ED",
    darkSurface: "#121E2A",
  },
  zamrud: {
    key: "zamrud",
    label: "Aksen Hijau Zamrud (Bingkai UI)",
    motifName: "Aksen Zamrud",
    motifPattern: "tenun_ikat",
    lightAccent: "#1B5E3F",
    lightSurface: "#E3F2EA",
    darkAccent: "#5CC492",
    darkSurface: "#12241B",
  },
  lembayung: {
    key: "lembayung",
    label: "Aksen Ungu Lembayung (Bingkai UI)",
    motifName: "Aksen Lembayung",
    motifPattern: "tenun_ikat",
    lightAccent: "#5C2D7A",
    lightSurface: "#EFE7F5",
    darkAccent: "#C294E8",
    darkSurface: "#22162A",
  },
};

export interface PalettePresetSpec {
  key: PalettePresetKey;
  label: string;
  light: {
    bg: string;
    surface: string;
    text: string;
    muted: string;
    accent: string;
    ctaBg: string;
    ctaText: string;
    border: string;
  };
  dark: {
    bg: string;
    surface: string;
    text: string;
    muted: string;
    accent: string;
    ctaBg: string;
    ctaText: string;
    border: string;
  };
}

export const PALETTE_PRESETS: Record<PalettePresetKey, PalettePresetSpec> = {
  lontar_songket: {
    key: "lontar_songket",
    label: "Lontar & Marun Songket (Bawaan PRD)",
    light: {
      bg: "#FAF6EE",
      surface: "#F2EADB",
      text: "#1F1812",
      muted: "#544639",
      accent: "#7A5608",
      ctaBg: "#9E2A2B",
      ctaText: "#FAF6EE",
      border: "#8A765E",
    },
    dark: {
      bg: "#16110D",
      surface: "#221B15",
      text: "#FAF6EE",
      muted: "#D2C5B0",
      accent: "#E0A938",
      ctaBg: "#E0A938",
      ctaText: "#16110D",
      border: "#8C7A65",
    },
  },
  keraton_soga: {
    key: "keraton_soga",
    label: "Keraton Soga & Kayu Jati",
    light: {
      bg: "#FBF7F0",
      surface: "#F1E7D6",
      text: "#1E1610",
      muted: "#574636",
      accent: "#7A4E1D",
      ctaBg: "#7A4E1D",
      ctaText: "#FAF6EE",
      border: "#8B7359",
    },
    dark: {
      bg: "#17120D",
      surface: "#241C14",
      text: "#FAF6EE",
      muted: "#D6C7B2",
      accent: "#E3A857",
      ctaBg: "#E3A857",
      ctaText: "#17120D",
      border: "#917B62",
    },
  },
  pesisir_indigo: {
    key: "pesisir_indigo",
    label: "Pesisir Mega Mendung Indigo",
    light: {
      bg: "#F8F7F2",
      surface: "#EBF0F4",
      text: "#171B21",
      muted: "#444E5C",
      accent: "#1B4D7A",
      ctaBg: "#1B4D7A",
      ctaText: "#FAF6EE",
      border: "#687A8F",
    },
    dark: {
      bg: "#10151C",
      surface: "#19222E",
      text: "#F6F8FA",
      muted: "#C4D1E0",
      accent: "#6BB0ED",
      ctaBg: "#6BB0ED",
      ctaText: "#10151C",
      border: "#6E859E",
    },
  },
  rimba_zamrud: {
    key: "rimba_zamrud",
    label: "Rimba Tenun Zamrud",
    light: {
      bg: "#F8F7F1",
      surface: "#EAEFE7",
      text: "#181E19",
      muted: "#455348",
      accent: "#1B5E3F",
      ctaBg: "#1B5E3F",
      ctaText: "#FAF6EE",
      border: "#6B8071",
    },
    dark: {
      bg: "#101713",
      surface: "#1A251E",
      text: "#F5F7F3",
      muted: "#C3D4C8",
      accent: "#5CC492",
      ctaBg: "#5CC492",
      ctaText: "#101713",
      border: "#6E8B78",
    },
  },
};

export const VALID_INTERNAL_ROUTES = [
  { label: "Halaman Pesan Tiket (/pesan)", href: "/pesan" },
  { label: "Etalase 5 Pementasan (/#etalase-pementasan)", href: "/#etalase-pementasan" },
  { label: "Etalase 5 Pementasan - Alias (/#pementasan)", href: "/#pementasan" },
  { label: "Info Hari-H & Lokasi (/#info)", href: "/#info" },
  { label: "Form Pengingat Rilis (/#pengingat)", href: "/#pengingat" },
  { label: "Cek & Unduh Tiket (/lacak)", href: "/lacak" },
  { label: "Beranda (/)", href: "/" },
] as const;

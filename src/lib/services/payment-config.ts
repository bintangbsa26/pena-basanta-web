import type {
  AntiBotConfig,
  BankAccountItem,
  ManualTransferContact,
  PaymentConfig,
  QrisConfig,
  QrisProviderId,
} from "@/types/domain";
import { parseQrisPayload } from "./qris";

export interface SimpleShowRef {
  id: string;
  className: string;
  title: string;
}

const ALL_QRIS_PROVIDERS: QrisProviderId[] = [
  "MAYAR",
  "QRIS_DYNAMIC",
  "QRIS_STATIC",
];

export function buildDefaultManualContacts(shows: SimpleShowRef[] = []): ManualTransferContact[] {
  const firstThree = shows.slice(0, 3).map((s) => s.id);
  const lastTwo = shows.slice(3, 5).map((s) => s.id);

  return [
    {
      id: "contact-a",
      name: "Narahubung A (Bendahara Tim 1)",
      role_label: "Narahubung Konfirmasi Transfer",
      whatsapp: "6281200000001",
      assigned_show_ids: firstThree,
      is_default: true,
      is_active: true,
      note: "Menangani konfirmasi transfer untuk 3 kelas pertama (08.00 - 21.00 WIB).",
    },
    {
      id: "contact-b",
      name: "Narahubung B (Bendahara Tim 2)",
      role_label: "Narahubung Konfirmasi Transfer",
      whatsapp: "6281200000002",
      assigned_show_ids: lastTwo,
      is_default: true,
      is_active: true,
      note: "Menangani konfirmasi transfer untuk 2 kelas berikutnya (08.00 - 21.00 WIB).",
    },
  ];
}

export function normalizePaymentConfig(
  raw: Partial<PaymentConfig> | null | undefined,
  shows: SimpleShowRef[] = []
): PaymentConfig {
  const base = raw ?? {};

  const primaryBankName = base.bank_name ?? "BCA";
  const primaryBankNumber = base.bank_account_number ?? "";
  const primaryBankHolder = base.bank_account_holder ?? "";

  const bankAccounts: BankAccountItem[] =
    Array.isArray(base.bank_accounts) && base.bank_accounts.length > 0
      ? base.bank_accounts.map((acc, idx) => ({
          id: acc.id || `bank-${idx + 1}`,
          bank_name: acc.bank_name ?? "",
          account_number: acc.account_number ?? "",
          account_holder: acc.account_holder ?? "",
          note: acc.note ?? "",
          is_active: acc.is_active !== false,
        }))
      : [
          {
            id: "bank-1",
            bank_name: primaryBankName,
            account_number: primaryBankNumber,
            account_holder: primaryBankHolder,
            note: "Rekening utama panitia",
            is_active: true,
          },
        ];

  const primaryActive = bankAccounts.find((b) => b.is_active) ?? bankAccounts[0];

  const rawQris = base.qris_config;
  const rawOrder = Array.isArray(rawQris?.providers_order)
    ? rawQris.providers_order.filter((p): p is QrisProviderId =>
        ALL_QRIS_PROVIDERS.includes(p as QrisProviderId)
      )
    : [];
  const providersOrder: QrisProviderId[] = [
    ...rawOrder,
    ...ALL_QRIS_PROVIDERS.filter((p) => !rawOrder.includes(p)),
  ];

  const qrisConfig: QrisConfig = {
    providers_order: providersOrder,
    auto_failover_enabled: rawQris?.auto_failover_enabled ?? true,
    allow_manual_switch: rawQris?.allow_manual_switch ?? true,
    mayar_enabled: rawQris?.mayar_enabled ?? Boolean(process.env.MAYAR_API_KEY),
    mayar_is_production:
      rawQris?.mayar_is_production ?? process.env.MAYAR_IS_PRODUCTION === "true",
    mayar_api_key: rawQris?.mayar_api_key ?? "",
    qris_dynamic_enabled: rawQris?.qris_dynamic_enabled ?? true,
    qris_static_payload: rawQris?.qris_static_payload ?? "",
    qris_merchant_name: rawQris?.qris_merchant_name ?? "PANITIA PENA BASANTA",
    qris_merchant_city: rawQris?.qris_merchant_city ?? "INDONESIA",
    qris_nmid: rawQris?.qris_nmid ?? "",
    qris_auto_mutasi_enabled: rawQris?.qris_auto_mutasi_enabled ?? true,
    qris_mutasi_secret: rawQris?.qris_mutasi_secret ?? "",
    qris_unique_code_enabled:
      rawQris?.qris_unique_code_enabled ?? Boolean(rawQris?.qris_auto_mutasi_enabled ?? true),
    qris_static_enabled: rawQris?.qris_static_enabled ?? true,
    qris_static_image_url: rawQris?.qris_static_image_url ?? "",
    qris_instructions:
      rawQris?.qris_instructions ??
      "Scan kode QRIS di bawah menggunakan aplikasi mobile banking atau e-wallet (BCA, Mandiri, BRI, BNI, GoPay, OVO, DANA, ShopeePay, LinkAja), lalu selesaikan pembayaran sesuai nominal.",
  };

  const rawAntibot = base.antibot_config;
  const antibotConfig: AntiBotConfig = {
    enabled: rawAntibot?.enabled ?? true,
    mode: rawAntibot?.mode ?? "AUTO",
    turnstile_site_key: rawAntibot?.turnstile_site_key ?? "",
    turnstile_secret_key: rawAntibot?.turnstile_secret_key ?? "",
    challenge_difficulty: Math.max(
      1,
      Math.min(4, Number(rawAntibot?.challenge_difficulty ?? 2) || 2)
    ),
  };

  const manualContacts: ManualTransferContact[] =
    Array.isArray(base.manual_transfer_contacts) && base.manual_transfer_contacts.length > 0
      ? base.manual_transfer_contacts.map((c, idx) => ({
          id: c.id || `contact-${idx + 1}`,
          name: c.name ?? `Narahubung ${idx + 1}`,
          role_label: c.role_label ?? "Narahubung Konfirmasi Transfer",
          whatsapp: c.whatsapp ?? "",
          assigned_show_ids: Array.isArray(c.assigned_show_ids) ? c.assigned_show_ids : [],
          is_default: Boolean(c.is_default),
          is_active: c.is_active !== false,
          note: c.note ?? "",
        }))
      : buildDefaultManualContacts(shows);

  return {
    pg_auto_enabled: base.pg_auto_enabled ?? true,
    manual_transfer_enabled: base.manual_transfer_enabled ?? true,
    pay_at_school_enabled: base.pay_at_school_enabled ?? true,
    default_payment_method: base.default_payment_method ?? "PG_AUTO",
    checkout_payment_note: base.checkout_payment_note ?? "",
    qris_expiry_minutes: Math.max(5, Math.min(180, Number(base.qris_expiry_minutes ?? 20) || 20)),
    manual_transfer_deadline_hours: Math.max(
      1,
      Math.min(168, Number(base.manual_transfer_deadline_hours ?? 24) || 24)
    ),
    manual_transfer_instructions:
      base.manual_transfer_instructions ??
      "Transfer sesuai nominal tepat ke salah satu rekening resmi panitia di bawah, lalu kirim bukti transfer langsung ke WhatsApp narahubung kelas terkait untuk konfirmasi.",
    onsite_cap_percent: Math.max(0, Math.min(100, Number(base.onsite_cap_percent ?? 25))),
    onsite_max_unpaid_per_wa: Math.max(
      1,
      Math.min(5, Number(base.onsite_max_unpaid_per_wa ?? 1) || 1)
    ),
    onsite_deadline_note:
      base.onsite_deadline_note ?? "Harap melunasi sebelum open gate Hari-H agar kuota tidak dilepas.",
    mdr_mode: base.mdr_mode ?? "BUYER_PAYS",
    mdr_percent: Math.max(0, Math.min(15, Number(base.mdr_percent ?? 0))),
    mdr_fixed_idr: Math.max(0, Number(base.mdr_fixed_idr ?? 0)),
    unique_code_enabled: base.unique_code_enabled ?? true,
    bank_name: primaryActive?.bank_name ?? primaryBankName,
    bank_account_number: primaryActive?.account_number ?? primaryBankNumber,
    bank_account_holder: primaryActive?.account_holder ?? primaryBankHolder,
    bank_accounts: bankAccounts,
    manual_transfer_contacts: manualContacts,
    qris_config: qrisConfig,
    antibot_config: antibotConfig,
    pay_at_school_info:
      base.pay_at_school_info ??
      "Pembayaran langsung dilayani di meja panitia kelas 11 pada jam istirahat sekolah atau di loket pengambilan tiket pada Hari-H sebelum open gate.",
    show_barometer: base.show_barometer ?? true,
    archive_started_at: base.archive_started_at ?? null,
    pii_purged_at: base.pii_purged_at ?? null,
  };
}

/**
 * Strips all secret API keys before returning paymentConfig to any public API or client bundle.
 */
export function sanitizePublicPaymentConfig(
  raw: Partial<PaymentConfig> | null | undefined,
  shows: SimpleShowRef[] = []
): PaymentConfig {
  const cfg = normalizePaymentConfig(raw, shows);
  const qris = cfg.qris_config!;
  const antibot = cfg.antibot_config!;

  const hasMayar = Boolean(qris.mayar_api_key?.trim() || process.env.MAYAR_API_KEY);
  const dynamicParsed = qris.qris_static_payload ? parseQrisPayload(qris.qris_static_payload) : null;
  const hasMutasiAuto = Boolean(qris.qris_auto_mutasi_enabled && qris.qris_mutasi_secret?.trim());
  const hasTurnstileKeys = Boolean(
    (antibot.turnstile_site_key?.trim() || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) &&
      (antibot.turnstile_secret_key?.trim() || process.env.TURNSTILE_SECRET_KEY)
  );

  return {
    ...cfg,
    bank_accounts: (cfg.bank_accounts ?? []).filter((b) => b.is_active),
    manual_transfer_contacts: (cfg.manual_transfer_contacts ?? []).filter((c) => c.is_active),
    qris_config: {
      providers_order: qris.providers_order,
      auto_failover_enabled: qris.auto_failover_enabled,
      allow_manual_switch: qris.allow_manual_switch,
      mayar_enabled: qris.mayar_enabled,
      mayar_is_production: qris.mayar_is_production,
      mayar_configured: hasMayar,
      qris_dynamic_enabled: qris.qris_dynamic_enabled,
      qris_dynamic_ready: Boolean(dynamicParsed?.valid || qris.qris_dynamic_enabled),
      qris_auto_mutasi_enabled: qris.qris_auto_mutasi_enabled,
      qris_auto_mutasi_ready: hasMutasiAuto,
      qris_unique_code_enabled: qris.qris_unique_code_enabled,
      qris_merchant_name: dynamicParsed?.merchantName || qris.qris_merchant_name,
      qris_merchant_city: dynamicParsed?.merchantCity || qris.qris_merchant_city,
      qris_nmid: dynamicParsed?.nmid || qris.qris_nmid,
      qris_static_enabled: qris.qris_static_enabled,
      qris_static_ready: Boolean(qris.qris_static_image_url?.trim()),
      qris_static_image_url: qris.qris_static_image_url,
      qris_instructions: qris.qris_instructions,
    },
    antibot_config: {
      enabled: antibot.enabled,
      mode: antibot.mode,
      turnstile_site_key:
        antibot.turnstile_site_key?.trim() || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "",
      challenge_difficulty: antibot.challenge_difficulty,
      turnstile_configured: hasTurnstileKeys,
    },
  };
}

export interface ResolvedManualContact extends ManualTransferContact {
  assignedClassNames: string[];
}

/**
 * Resolves which active manual transfer contact(s) should be shown for a given set of
 * show IDs (from ticket product sessions). If no specific showId is attached (ALL_ACCESS),
 * returns all active contacts labeled with their assigned classes so the buyer can pick
 * the contact for their class!
 */
export function resolveManualContactsForShows(
  cfg: PaymentConfig,
  targetShowIds: string[],
  allShows: SimpleShowRef[]
): ResolvedManualContact[] {
  const showNameMap = new Map(allShows.map((s) => [s.id, s.className]));
  const activeContacts = (cfg.manual_transfer_contacts ?? []).filter((c) => c.is_active);

  const decorate = (c: ManualTransferContact): ResolvedManualContact => ({
    ...c,
    assignedClassNames: c.assigned_show_ids
      .map((id) => showNameMap.get(id))
      .filter((name): name is string => Boolean(name)),
  });

  if (targetShowIds.length > 0) {
    const matched = activeContacts.filter((c) =>
      c.assigned_show_ids.some((id) => targetShowIds.includes(id))
    );
    if (matched.length > 0) {
      return matched.map(decorate);
    }
    const defaults = activeContacts.filter((c) => c.is_default);
    if (defaults.length > 0) {
      return defaults.map(decorate);
    }
  }

  return activeContacts.map(decorate);
}

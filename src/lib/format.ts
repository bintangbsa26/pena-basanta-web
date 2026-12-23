export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTimeId(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "-";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function formatOrderStatusLabel(status: string): string {
  switch (status) {
    case "PENDING_PG":
      return "Menunggu Pembayaran Otomatis";
    case "PENDING_MANUAL":
      return "Menunggu Verifikasi Bukti Transfer";
    case "RESERVED_ONSITE":
      return "Terdaftar - Bayar di Sekolah";
    case "PAID":
      return "Lunas - Siap Tukar Gelang";
    case "REDEEMED":
      return "Sudah Tukar Gelang";
    case "CANCELLED":
      return "Dibatalkan";
    case "LATE_PAYMENT_NEEDS_REVIEW":
      return "Pembayaran Terlambat - Perlu Review Panitia";
    default:
      return status;
  }
}

export function formatPaymentMethodLabel(method: string): string {
  switch (method) {
    case "PG_AUTO":
      return "Otomatis (QRIS / VA / E-Wallet)";
    case "MANUAL_TRANSFER":
      return "Transfer Bank Manual";
    case "PAY_AT_SCHOOL":
      return "Bayar di Sekolah";
    default:
      return method;
  }
}

export function formatPhaseLabel(phase: string): string {
  switch (phase) {
    case "TEASER":
      return "Fase 1: Teaser & Coming Soon";
    case "SALES":
      return "Fase 2: Penjualan Tiket";
    case "SHOWDAY":
      return "Fase 3: Hari-H (Showday)";
    case "ARCHIVE":
      return "Fase 4: Arsip Digital";
    default:
      return phase;
  }
}

/**
 * EMVCo / Bank Indonesia QRIS Parser & Dynamic Nominal Generator.
 * Pure TypeScript, zero external dependencies, works offline/online.
 */

export interface ParsedQrisInfo {
  valid: boolean;
  error?: string;
  pointOfInitiation: "STATIC" | "DYNAMIC" | "UNKNOWN";
  merchantName: string;
  merchantCity: string;
  nmid: string;
  currencyCode: string;
  existingAmount: number | null;
  crcValid: boolean;
  rawWithoutCrc: string;
}

interface TlvField {
  tag: string;
  value: string;
}

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, no xorout) per EMVCo QR Code Specification.
 */
export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function parseTlv(payload: string): TlvField[] | null {
  const fields: TlvField[] = [];
  let cursor = 0;
  while (cursor < payload.length) {
    if (cursor + 4 > payload.length) return null;
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      return null;
    }
    const len = Number.parseInt(lenStr, 10);
    const start = cursor + 4;
    const end = start + len;
    if (end > payload.length) return null;
    fields.push({ tag, value: payload.slice(start, end) });
    cursor = end;
  }
  return fields;
}

function encodeTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${tag}${len}${value}`;
}

export function parseQrisPayload(rawInput: string): ParsedQrisInfo {
  const raw = rawInput.trim();
  const empty: ParsedQrisInfo = {
    valid: false,
    pointOfInitiation: "UNKNOWN",
    merchantName: "",
    merchantCity: "",
    nmid: "",
    currencyCode: "",
    existingAmount: null,
    crcValid: false,
    rawWithoutCrc: "",
  };

  if (!raw || raw.length < 32) {
    return { ...empty, error: "Payload QRIS terlalu pendek atau kosong." };
  }
  if (!raw.startsWith("000201")) {
    return { ...empty, error: "Format tidak diawali header EMVCo QRIS (000201)." };
  }

  const fields = parseTlv(raw);
  if (!fields || fields.length < 4) {
    return { ...empty, error: "Struktur TLV EMVCo QRIS tidak valid." };
  }

  const last = fields[fields.length - 1];
  const hasCrcTag = last.tag === "63" && last.value.length === 4;
  const rawWithoutCrc = hasCrcTag ? raw.slice(0, raw.length - 4) : `${raw}6304`;
  const computedCrc = crc16CcittFalse(rawWithoutCrc);
  const crcValid = hasCrcTag && last.value.toUpperCase() === computedCrc;

  const findTag = (tag: string) => fields.find((f) => f.tag === tag)?.value ?? "";
  const poi = findTag("01");
  const merchantName = findTag("59");
  const merchantCity = findTag("60");
  const currencyCode = findTag("53");
  const amountStr = findTag("54");

  // Extract NMID from tag 51 (National Merchant ID) or tag 26-50 sub-tags
  let nmid = "";
  const tag51 = findTag("51");
  if (tag51) {
    const sub51 = parseTlv(tag51);
    nmid = sub51?.find((s) => s.tag === "02")?.value ?? "";
  }
  if (!nmid) {
    for (const f of fields) {
      const tagNum = Number.parseInt(f.tag, 10);
      if (tagNum >= 26 && tagNum <= 50) {
        const sub = parseTlv(f.value);
        const found = sub?.find((s) => s.tag === "02")?.value;
        if (found) {
          nmid = found;
          break;
        }
      }
    }
  }

  if (!merchantName) {
    return {
      ...empty,
      crcValid,
      rawWithoutCrc,
      error: "Nama merchant (tag 59) tidak ditemukan pada payload QRIS.",
    };
  }

  return {
    valid: crcValid,
    error: crcValid ? undefined : "Checksum CRC-16 QRIS tidak cocok. Pastikan seluruh teks QRIS tersalin utuh.",
    pointOfInitiation: poi === "11" ? "STATIC" : poi === "12" ? "DYNAMIC" : "UNKNOWN",
    merchantName,
    merchantCity,
    nmid,
    currencyCode,
    existingAmount: amountStr ? Number(amountStr) || null : null,
    crcValid,
    rawWithoutCrc,
  };
}

/**
 * Converts a static (or existing) EMVCo QRIS string into a Dynamic QRIS string locked
 * to the exact transaction amount in Rupiah (IDR), with freshly recomputed CRC-16.
 */
export function generateDynamicQris(staticQris: string, amountIdr: number): string {
  const raw = staticQris.trim();
  const parsed = parseQrisPayload(raw);
  if (!parsed.valid) {
    throw new Error(parsed.error ?? "Payload QRIS tidak valid.");
  }

  const roundedAmount = Math.max(0, Math.round(amountIdr));
  const fields = parseTlv(raw);
  if (!fields) {
    throw new Error("Struktur QRIS tidak dapat diproses.");
  }

  // Filter out existing tag 54 (amount) and tag 63 (CRC)
  const rebuilt: TlvField[] = [];
  let hasTag01 = false;
  let insertedAmount = false;

  for (const field of fields) {
    if (field.tag === "63" || field.tag === "54") {
      continue;
    }
    if (field.tag === "01") {
      hasTag01 = true;
      rebuilt.push({ tag: "01", value: roundedAmount > 0 ? "12" : "11" });
      continue;
    }
    if (!insertedAmount && roundedAmount > 0 && Number.parseInt(field.tag, 10) > 54) {
      rebuilt.push({ tag: "54", value: String(roundedAmount) });
      insertedAmount = true;
    }
    rebuilt.push(field);
  }

  if (!hasTag01) {
    rebuilt.splice(1, 0, { tag: "01", value: roundedAmount > 0 ? "12" : "11" });
  }
  if (!insertedAmount && roundedAmount > 0) {
    rebuilt.push({ tag: "54", value: String(roundedAmount) });
  }

  const bodyWithoutCrc = `${rebuilt.map((f) => encodeTlv(f.tag, f.value)).join("")}6304`;
  const crc = crc16CcittFalse(bodyWithoutCrc);
  return `${bodyWithoutCrc}${crc}`;
}

/**
 * Generates a structurally valid EMVCo QRIS payload (with valid CRC-16) for default/initial
 * setup before the school pastes its official merchant QRIS string in Admin.
 */
export function buildPlaceholderMerchantQris(
  merchantName = "PANITIA PENA BASANTA",
  merchantCity = "INDONESIA",
  nmid = "ID1026000000001"
): string {
  const cleanMerchant = merchantName.toUpperCase().replace(/[^A-Z0-9 .-]/g, "").slice(0, 25) || "PENA BASANTA";
  const cleanCity = merchantCity.toUpperCase().replace(/[^A-Z0-9 .-]/g, "").slice(0, 15) || "INDONESIA";
  const cleanNmid = nmid.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 25) || "ID1026000000001";

  const tag51Value =
    encodeTlv("00", "ID.CO.QRIS.WWW") +
    encodeTlv("02", cleanNmid) +
    encodeTlv("03", "UMI");

  const body =
    encodeTlv("00", "01") +
    encodeTlv("01", "11") +
    encodeTlv("51", tag51Value) +
    encodeTlv("52", "8299") +
    encodeTlv("53", "360") +
    encodeTlv("58", "ID") +
    encodeTlv("59", cleanMerchant) +
    encodeTlv("60", cleanCity) +
    encodeTlv("61", "10110") +
    "6304";

  return `${body}${crc16CcittFalse(body)}`;
}

/**
 * Extracts candidate Rupiah amounts (integers >= 1000) from Indonesian bank/e-wallet
 * notification text (GoPay Merchant, DANA Bisnis, BCA, BRI, Mandiri, ShopeePay, etc.).
 * Examples:
 * - "Pembayaran QRIS sebesar Rp 35.127 telah diterima" -> [35127]
 * - "Anda menerima Rp70.250,00 dari QRIS" -> [70250]
 * - "IDR 105,312.00 berhasil masuk" -> [105312]
 */
export function extractRupiahAmountsFromText(text: string): number[] {
  if (!text || typeof text !== "string") return [];
  const results = new Set<number>();

  // Match patterns with Rp / IDR prefix first (highest confidence)
  const currencyRegex = /(?:Rp\.?|IDR)\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,9})(?:[.,]00)?/gi;
  for (const match of text.matchAll(currencyRegex)) {
    const digits = match[1].replace(/[.,]/g, "");
    const num = Number.parseInt(digits, 10);
    if (Number.isFinite(num) && num >= 1000 && num <= 100_000_000) {
      results.add(num);
    }
  }

  // Also match standalone thousand-separated numbers like 35.127 or 70,250
  const sepRegex = /\b([0-9]{1,3}(?:[.,][0-9]{3})+)(?:[.,]00)?\b/g;
  for (const match of text.matchAll(sepRegex)) {
    const digits = match[1].replace(/[.,]/g, "");
    const num = Number.parseInt(digits, 10);
    if (Number.isFinite(num) && num >= 1000 && num <= 100_000_000) {
      results.add(num);
    }
  }

  // Fallback: plain integer >= 1000 if no formatted number matched
  if (results.size === 0) {
    const plainRegex = /\b([0-9]{4,9})\b/g;
    for (const match of text.matchAll(plainRegex)) {
      const num = Number.parseInt(match[1], 10);
      if (Number.isFinite(num) && num >= 1000 && num <= 100_000_000) {
        results.add(num);
      }
    }
  }

  return Array.from(results);
}

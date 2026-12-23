const TAG_RE = /<[^>]*>/g;
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizePlainText(input: string, maxLength = 2000): string {
  return input
    .replace(TAG_RE, "")
    .replace(CTRL_RE, "")
    .replace(/\u2014/g, ", ") // enforce no accidental em-dash injection
    .trim()
    .slice(0, maxLength);
}

export function sanitizeMultilineText(input: string, maxLength = 6000): string {
  return input
    .replace(TAG_RE, "")
    .replace(CTRL_RE, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLength);
}

export function normalizeIndonesianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "").trim();
  let normalized = digits.replace(/^\+/, "");
  if (normalized.startsWith("0")) {
    normalized = "62" + normalized.slice(1);
  } else if (normalized.startsWith("8")) {
    normalized = "62" + normalized;
  }
  if (!/^628\d{7,12}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function maskPhone(phone: string): string {
  if (phone.length <= 6) return "****";
  return `${phone.slice(0, 4)}****${phone.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export interface ParsedTrailer {
  provider: "youtube" | "instagram";
  embedUrl: string;
  thumbnailUrl: string | null;
  canonicalUrl: string;
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const IG_CODE_RE = /^[a-zA-Z0-9_-]{5,32}$/;

export function parseAllowedTrailerUrl(rawUrl: string): ParsedTrailer | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();

  // Official YouTube domains only
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    if (!YOUTUBE_ID_RE.test(id)) return null;
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
    };
  }

  if (host === "youtube.com" || host === "www.youtube.com" || host === "m.youtube.com") {
    let id = parsed.searchParams.get("v") ?? "";
    if (!id) {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if ((segments[0] === "embed" || segments[0] === "shorts") && segments[1]) {
        id = segments[1];
      }
    }
    if (!YOUTUBE_ID_RE.test(id)) return null;
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
    };
  }

  // Official Instagram domains only
  if (host === "instagram.com" || host === "www.instagram.com") {
    const segments = parsed.pathname.split("/").filter(Boolean);
    if ((segments[0] === "reel" || segments[0] === "p" || segments[0] === "tv") && segments[1]) {
      const code = segments[1];
      if (!IG_CODE_RE.test(code)) return null;
      return {
        provider: "instagram",
        embedUrl: `https://www.instagram.com/${segments[0]}/${code}/embed/`,
        thumbnailUrl: null,
        canonicalUrl: `https://www.instagram.com/${segments[0]}/${code}/`,
      };
    }
    return null;
  }

  return null;
}

export function isAllowedSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

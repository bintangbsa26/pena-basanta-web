import { PALETTE_PRESETS, type ThemeTokens } from "@/types/domain";

const HEX_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

export function isValidHexColor(hex: string): boolean {
  return HEX_RE.test(hex.trim());
}

function expandHex(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return [r, g, b];
}

function linearize(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = expandHex(hex);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ContrastCheckResult {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minRequired: number;
  pass: boolean;
}

export function resolveEffectivePalette(tokens: ThemeTokens) {
  const preset = PALETTE_PRESETS[tokens.palette_preset] ?? PALETTE_PRESETS.lontar_songket;
  return {
    light: {
      bg: tokens.custom_light_bg && isValidHexColor(tokens.custom_light_bg) ? tokens.custom_light_bg : preset.light.bg,
      surface: preset.light.surface,
      text:
        tokens.custom_light_text && isValidHexColor(tokens.custom_light_text)
          ? tokens.custom_light_text
          : preset.light.text,
      muted: preset.light.muted,
      accent:
        tokens.custom_light_accent && isValidHexColor(tokens.custom_light_accent)
          ? tokens.custom_light_accent
          : preset.light.accent,
      ctaBg:
        tokens.custom_light_cta_bg && isValidHexColor(tokens.custom_light_cta_bg)
          ? tokens.custom_light_cta_bg
          : preset.light.ctaBg,
      ctaText:
        tokens.custom_light_cta_text && isValidHexColor(tokens.custom_light_cta_text)
          ? tokens.custom_light_cta_text
          : preset.light.ctaText,
      border: preset.light.border,
    },
    dark: {
      bg: tokens.custom_dark_bg && isValidHexColor(tokens.custom_dark_bg) ? tokens.custom_dark_bg : preset.dark.bg,
      surface: preset.dark.surface,
      text:
        tokens.custom_dark_text && isValidHexColor(tokens.custom_dark_text)
          ? tokens.custom_dark_text
          : preset.dark.text,
      muted: preset.dark.muted,
      accent:
        tokens.custom_dark_accent && isValidHexColor(tokens.custom_dark_accent)
          ? tokens.custom_dark_accent
          : preset.dark.accent,
      ctaBg:
        tokens.custom_dark_cta_bg && isValidHexColor(tokens.custom_dark_cta_bg)
          ? tokens.custom_dark_cta_bg
          : preset.dark.ctaBg,
      ctaText:
        tokens.custom_dark_cta_text && isValidHexColor(tokens.custom_dark_cta_text)
          ? tokens.custom_dark_cta_text
          : preset.dark.ctaText,
      border: preset.dark.border,
    },
  };
}

export function validateThemeTokensContrast(tokens: ThemeTokens): {
  valid: boolean;
  checks: ContrastCheckResult[];
} {
  const palette = resolveEffectivePalette(tokens);
  const pairs: Array<[string, string, string, number]> = [
    ["Mode Terang: Teks Utama di Kanvas", palette.light.text, palette.light.bg, 4.5],
    ["Mode Terang: Teks Sekunder di Kanvas", palette.light.muted, palette.light.bg, 4.5],
    ["Mode Terang: Aksen Tautan/Label di Kanvas", palette.light.accent, palette.light.bg, 4.5],
    ["Mode Terang: Teks Tombol CTA Utama", palette.light.ctaText, palette.light.ctaBg, 4.5],
    ["Mode Gelap: Teks Utama di Kanvas", palette.dark.text, palette.dark.bg, 4.5],
    ["Mode Gelap: Teks Sekunder di Kanvas", palette.dark.muted, palette.dark.bg, 4.5],
    ["Mode Gelap: Aksen Tautan/Label di Kanvas", palette.dark.accent, palette.dark.bg, 4.5],
    ["Mode Gelap: Teks Tombol CTA Utama", palette.dark.ctaText, palette.dark.ctaBg, 4.5],
  ];

  const checks: ContrastCheckResult[] = pairs.map(([label, fg, bg, minRequired]) => {
    const ratio = contrastRatio(fg, bg);
    return {
      label,
      foreground: fg,
      background: bg,
      ratio: Math.round(ratio * 100) / 100,
      minRequired,
      pass: ratio >= minRequired,
    };
  });

  return {
    valid: checks.every((c) => c.pass),
    checks,
  };
}

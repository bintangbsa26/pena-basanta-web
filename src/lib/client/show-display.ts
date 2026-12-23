import type { RegionThemeKey } from "@/types/domain";

/**
 * Locked WCAG AA UI frame accent variables per class (strictly UI frame/badge only,
 * NEVER alters story genre, title, or poster artwork).
 */
export const CLASS_FRAME_ACCENTS: Record<
  RegionThemeKey,
  { accent: string; soft: string; label: string }
> = {
  soga: {
    accent: "var(--pb-soga)",
    soft: "var(--pb-soga-soft)",
    label: "Aksen Cokelat Soga",
  },
  songket: {
    accent: "var(--pb-songket)",
    soft: "var(--pb-songket-soft)",
    label: "Aksen Merah Marun",
  },
  megamendung: {
    accent: "var(--pb-indigo)",
    soft: "var(--pb-indigo-soft)",
    label: "Aksen Biru Indigo",
  },
  zamrud: {
    accent: "var(--pb-zamrud)",
    soft: "var(--pb-zamrud-soft)",
    label: "Aksen Hijau Zamrud",
  },
  lembayung: {
    accent: "var(--pb-lembayung)",
    soft: "var(--pb-lembayung-soft)",
    label: "Aksen Ungu Lembayung",
  },
};

/**
 * Ensures older local databases seeded before the Batik-separation rule never show
 * legacy "Identitas motif ..." dummy taglines on the 5 show cards while preserving
 * any real tagline entered by Admin.
 */
export function normalizeNeutralTagline(tagline: string): string {
  if (/^Identitas motif\s/i.test(tagline.trim())) {
    return "[REAL DATA - Genre & tagline singkat pementasan diatur di Panel Admin]";
  }
  return tagline;
}

/**
 * Resolves the Light & Dark editorial hero banner pair:
 * Swaps cleanly between sunlit morning pendopo (Light) and nocturnal royal theater stage (Dark)
 * whenever Admin has not uploaded a custom image, while honoring custom CMS uploads.
 */
export function resolveHeroBannerPair(configuredUrl: string | undefined): {
  lightSrc: string;
  darkSrc: string;
} {
  if (
    !configuredUrl ||
    configuredUrl === "/artwork/hero-stage.svg" ||
    configuredUrl === "/artwork/hero-batik-stage.jpg" ||
    configuredUrl === "/artwork/hero-editorial-stage.jpg"
  ) {
    return {
      lightSrc: "/artwork/hero-stage-light.webp",
      darkSrc: "/artwork/hero-stage-dark.webp",
    };
  }
  return { lightSrc: configuredUrl, darkSrc: configuredUrl };
}

export function resolveHeroBannerUrl(configuredUrl: string | undefined): string {
  return resolveHeroBannerPair(configuredUrl).lightSrc;
}

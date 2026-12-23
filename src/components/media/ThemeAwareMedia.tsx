import React from "react";
import type { RegionThemeKey } from "@/types/domain";

const LEGACY_SVG_MAP: Record<string, { light: string; dark: string }> = {
  "/artwork/poster-soga.svg": {
    light: "/artwork/poster-slot-soga-light.webp",
    dark: "/artwork/poster-slot-soga-dark.webp",
  },
  "/artwork/poster-songket.svg": {
    light: "/artwork/poster-slot-songket-light.webp",
    dark: "/artwork/poster-slot-songket-dark.webp",
  },
  "/artwork/poster-megamendung.svg": {
    light: "/artwork/poster-slot-indigo-light.webp",
    dark: "/artwork/poster-slot-indigo-dark.webp",
  },
  "/artwork/poster-zamrud.svg": {
    light: "/artwork/poster-slot-zamrud-light.webp",
    dark: "/artwork/poster-slot-zamrud-dark.webp",
  },
  "/artwork/poster-lembayung.svg": {
    light: "/artwork/poster-slot-lembayung-light.webp",
    dark: "/artwork/poster-slot-lembayung-dark.webp",
  },
};

const REGION_SLOT_MAP: Record<RegionThemeKey, { light: string; dark: string }> = {
  soga: {
    light: "/artwork/poster-slot-soga-light.webp",
    dark: "/artwork/poster-slot-soga-dark.webp",
  },
  songket: {
    light: "/artwork/poster-slot-songket-light.webp",
    dark: "/artwork/poster-slot-songket-dark.webp",
  },
  megamendung: {
    light: "/artwork/poster-slot-indigo-light.webp",
    dark: "/artwork/poster-slot-indigo-dark.webp",
  },
  zamrud: {
    light: "/artwork/poster-slot-zamrud-light.webp",
    dark: "/artwork/poster-slot-zamrud-dark.webp",
  },
  lembayung: {
    light: "/artwork/poster-slot-lembayung-light.webp",
    dark: "/artwork/poster-slot-lembayung-dark.webp",
  },
};

export function resolveThemePosterSources(
  posterUrl: string | undefined,
  regionThemeKey: RegionThemeKey = "soga"
): { isPlaceholder: boolean; lightSrc: string; darkSrc: string } {
  const trimmed = (posterUrl ?? "").trim();
  if (!trimmed) {
    const slot = REGION_SLOT_MAP[regionThemeKey] ?? {
      light: "/artwork/poster-slot-light.webp",
      dark: "/artwork/poster-slot-dark.webp",
    };
    return { isPlaceholder: true, lightSrc: slot.light, darkSrc: slot.dark };
  }

  const legacy = LEGACY_SVG_MAP[trimmed];
  if (legacy) {
    return { isPlaceholder: true, lightSrc: legacy.light, darkSrc: legacy.dark };
  }

  return { isPlaceholder: false, lightSrc: trimmed, darkSrc: trimmed };
}

/**
 * Dual-layer Light/Dark image that switches immediately via CSS `[data-theme="dark"]`
 * (zero SSR hydration flash) and smoothly crossfades when the user toggles Light <-> Dark.
 */
export function ThemeAwareImage({
  lightSrc,
  darkSrc,
  alt,
  width,
  height,
  className = "",
  imgClassName = "h-full w-full object-cover",
  fetchPriority,
  loading,
  ariaHidden,
}: {
  lightSrc: string;
  darkSrc: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  imgClassName?: string;
  fetchPriority?: "high" | "low" | "auto";
  loading?: "eager" | "lazy";
  ariaHidden?: boolean;
}) {
  const isSame = lightSrc === darkSrc;

  return (
    <span className={`relative block overflow-hidden ${className}`} aria-hidden={ariaHidden}>
      <img
        src={lightSrc}
        alt={alt}
        width={width}
        height={height}
        fetchPriority={fetchPriority}
        loading={loading}
        className={`${imgClassName} ${isSame ? "" : "pb-theme-img-light"}`}
      />
      {!isSame ? (
        <img
          src={darkSrc}
          alt=""
          aria-hidden="true"
          width={width}
          height={height}
          fetchPriority={fetchPriority}
          loading={loading}
          className={`pointer-events-none absolute inset-0 ${imgClassName} pb-theme-img-dark`}
        />
      ) : null}
    </span>
  );
}

/**
 * Places any class poster cleanly inside the user's carved antique gold & turquoise baroque frame
 * (extracted from the user's uploaded 427x640 frame image with Light & Dark patina variants).
 *
 * Exact measured inner aperture of `poster-frame-{light,dark}.png` (427x640):
 * top=10.94%, right=14.52%, bottom=13.91%, left=14.75%
 * Poster is inset slightly wider (top=10.1%, right=13.6%, bottom=13.0%, left=13.8%)
 * behind the transparent PNG bevel so zero hairline gap ever appears.
 */
export function OrnatePosterFrame({
  posterUrl,
  alt,
  regionThemeKey = "soga",
  className = "",
  priority = false,
  overlayLabel,
  locked = false,
  lockedClassName,
  compact = false,
}: {
  posterUrl?: string;
  alt: string;
  regionThemeKey?: RegionThemeKey;
  className?: string;
  priority?: boolean;
  overlayLabel?: { className: string; title: string };
  locked?: boolean;
  lockedClassName?: string;
  compact?: boolean;
}) {
  const resolved = resolveThemePosterSources(posterUrl, regionThemeKey);

  return (
    <div
      className={`group relative mx-auto aspect-[427/640] w-full select-none ${className}`}
      style={{
        filter: compact
          ? "drop-shadow(0 6px 12px rgba(20, 14, 9, 0.24))"
          : "drop-shadow(0 16px 26px rgba(20, 14, 9, 0.28))",
      }}
    >
      {/* Inner recessed poster aperture tucked cleanly behind the antique frame bevel */}
      <div
        className="absolute overflow-hidden"
        style={{
          top: "11.4%",
          right: "13.7%",
          bottom: "11.7%",
          left: "13.7%",
          backgroundColor: "var(--pb-surface-strong)",
        }}
      >
        {locked ? (
          <div
            className="flex h-full w-full flex-col items-center justify-center p-4 text-center"
            style={{
              background:
                "radial-gradient(circle at 50% 35%, rgba(224,169,56,0.18), rgba(22,17,13,0.96) 76%)",
              color: "#FAF6EE",
            }}
          >
            <span
              className="font-display text-sm font-bold tracking-wide sm:text-base"
              style={{ color: "#E0A938" }}
            >
              Segera Diungkap
            </span>
            {lockedClassName ? (
              <span className="mt-1.5 text-[11px] leading-snug" style={{ color: "#D2C5B0" }}>
                Poster {lockedClassName}
              </span>
            ) : null}
          </div>
        ) : (
          <>
            <ThemeAwareImage
              lightSrc={resolved.lightSrc}
              darkSrc={resolved.darkSrc}
              alt={alt}
              width={600}
              height={900}
              fetchPriority={priority ? "high" : "auto"}
              loading={priority ? "eager" : "lazy"}
              className="h-full w-full"
              imgClassName="pb-poster-img h-full w-full object-cover"
            />
            {resolved.isPlaceholder && overlayLabel && !compact ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end p-3 text-center"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(16,12,9,0) 0%, rgba(16,12,9,0.72) 55%, rgba(16,12,9,0.92) 100%)",
                }}
              >
                <span
                  className="text-[10px] font-bold tracking-wider uppercase"
                  style={{ color: "#E0A938" }}
                >
                  {overlayLabel.className}
                </span>
                <span
                  className="mt-0.5 line-clamp-2 font-display text-xs font-bold leading-snug sm:text-sm"
                  style={{ color: "#FAF6EE" }}
                >
                  {overlayLabel.title}
                </span>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Antique Carved Baroque Frame Overlay (Theme-Aware Light & Dark WebP) */}
      <img
        src="/artwork/poster-frame-light.webp"
        alt=""
        aria-hidden="true"
        width={427}
        height={640}
        className="pb-theme-img-light pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
      />
      <img
        src="/artwork/poster-frame-dark.webp"
        alt=""
        aria-hidden="true"
        width={427}
        height={640}
        className="pb-theme-img-dark pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
      />
    </div>
  );
}

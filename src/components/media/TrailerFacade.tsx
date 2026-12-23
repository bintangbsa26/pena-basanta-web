"use client";

import React, { useState } from "react";
import { parseAllowedTrailerUrl } from "@/lib/security/sanitize";
import { PlayGlyph } from "@/components/icons/StageIcons";

interface TrailerFacadeProps {
  trailerUrl: string;
  showTitle: string;
  posterUrl?: string;
}

/**
 * Lazy-load video facade for YouTube and Instagram trailers.
 * Loads third-party iframe ONLY after explicit click to protect mobile data and CWV (R-40).
 */
export function TrailerFacade({ trailerUrl, showTitle, posterUrl }: TrailerFacadeProps) {
  const [activated, setActivated] = useState(false);
  const parsed = parseAllowedTrailerUrl(trailerUrl);

  if (!parsed) {
    return (
      <div
        className="flex aspect-video w-full flex-col items-center justify-center rounded border px-6 text-center"
        style={{
          backgroundColor: "var(--pb-surface)",
          borderColor: "var(--pb-border-subtle)",
        }}
      >
        <p className="font-display text-lg font-semibold" style={{ color: "var(--pb-text)" }}>
          Trailer belum ditautkan
        </p>
        <p className="mt-1 max-w-md text-sm" style={{ color: "var(--pb-muted)" }}>
          Panitia dapat menambahkan tautan resmi YouTube atau Instagram Reels untuk {showTitle} melalui menu Editor 5 Pementasan di Panel Admin.
        </p>
      </div>
    );
  }

  if (activated) {
    return (
      <div className="aspect-video w-full overflow-hidden rounded border" style={{ borderColor: "var(--pb-border)" }}>
        <iframe
          src={parsed.embedUrl}
          title={`Trailer ${showTitle}`}
          width={1280}
          height={720}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  const previewImg =
    parsed.thumbnailUrl ??
    (posterUrl && !posterUrl.endsWith(".svg") ? posterUrl : "/artwork/hero-stage-dark.webp");

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded border"
      style={{ borderColor: "var(--pb-border)", backgroundColor: "#16110D" }}
    >
      <img
        src={previewImg}
        alt={`Pratinjau trailer ${showTitle}`}
        width={1280}
        height={720}
        loading="lazy"
        className="h-full w-full object-cover opacity-80"
      />
      {/* Guaranteed dark scrim for WCAG AA text over image (R-25) */}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center"
        style={{
          background:
            "linear-gradient(180deg, rgba(22,17,13,0.45) 0%, rgba(22,17,13,0.78) 100%)",
        }}
      >
        <button
          type="button"
          onClick={() => setActivated(true)}
          aria-label={`Putar Trailer ${showTitle}`}
          className="inline-flex min-h-[48px] items-center gap-2.5 rounded px-5 py-3 text-sm font-semibold transition-transform hover:scale-[1.02]"
          style={{
            backgroundColor: "#E0A938",
            color: "#16110D",
          }}
        >
          <PlayGlyph className="h-4 w-4" />
          <span>Putar Trailer ({parsed.provider === "youtube" ? "YouTube" : "Instagram"})</span>
        </button>
        <p className="text-xs" style={{ color: "#FAF6EE" }}>
          Pemutar video dimuat saat tombol ditekan agar hemat kuota seluler.
        </p>
      </div>
    </div>
  );
}

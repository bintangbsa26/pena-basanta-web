"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import { TrailerFacade } from "@/components/media/TrailerFacade";
import { OrnatePosterFrame } from "@/components/media/ThemeAwareMedia";
import { CornerFiligree } from "@/components/nusantara/NusantaraOrnaments";
import {
  CLASS_FRAME_ACCENTS,
  normalizeNeutralTagline,
} from "@/lib/client/show-display";
import type { RegionThemeKey } from "@/types/domain";

export interface PreviewShowItem {
  id: string;
  slug: string;
  className: string;
  title: string;
  tagline: string;
  synopsisShort: string;
  posterUrl: string;
  trailerUrl: string;
  scheduleLabel: string;
  durationLabel: string;
  regionThemeKey: RegionThemeKey;
}

interface QuickPreviewModalProps {
  show: PreviewShowItem | null;
  onClose: () => void;
  onSelectSupport?: (showId: string) => void;
  showTicketCta?: boolean;
}

/**
 * Accessible WAI-ARIA Modal Preview Cepat (shared between Landing Etalase "Intip Cepat" and /pesan):
 * - Focus trap (Tab / Shift+Tab stays inside dialog)
 * - Escape closes modal and restores focus to trigger
 * - Clean poster artwork with ZERO batik pattern overlay on top of the poster
 * - Lazy-load YouTube/Instagram trailer facade
 */
export function QuickPreviewModal({
  show,
  onClose,
  onSelectSupport,
  showTicketCta = true,
}: QuickPreviewModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!show) return;
    previousActiveRef.current = document.activeElement as HTMLElement | null;

    const getFocusable = () => {
      const modalEl = dialogRef.current;
      if (!modalEl) return [];
      return Array.from(
        modalEl.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };

    const rafId = requestAnimationFrame(() => {
      getFocusable()[0]?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const head = focusables[0];
        const tail = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === head) {
          e.preventDefault();
          tail.focus();
        } else if (!e.shiftKey && document.activeElement === tail) {
          e.preventDefault();
          head.focus();
        }
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
      previousActiveRef.current?.focus();
    };
  }, [show, onClose]);

  const frameAccent = show
    ? (CLASS_FRAME_ACCENTS[show.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga)
    : CLASS_FRAME_ACCENTS.soga;

  return (
    <AnimatePresence>
      {show ? (
        <m.div
          key="quick-preview-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          style={{ backgroundColor: "rgba(16, 12, 9, 0.78)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <m.div
            ref={dialogRef}
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-preview-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="pb-glass-panel pb-modal-scroll relative max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl"
            style={{
              borderColor: frameAccent.accent,
            }}
          >
            {/* Outer modal corner ornaments only (never on top of poster) */}
            <CornerFiligree position="tl" color={frameAccent.accent} className="h-9 w-9 opacity-60" />
            <CornerFiligree position="br" color={frameAccent.accent} className="h-9 w-9 opacity-60" />

            <div className="relative z-10 p-5 sm:p-7">
              <div
                className="flex items-start justify-between gap-4 border-b pb-4"
                style={{ borderColor: "var(--pb-hairline)" }}
              >
                <div className="min-w-0">
                  <span
                    className="inline-block rounded px-2.5 py-0.5 text-xs font-bold"
                    style={{ backgroundColor: frameAccent.soft, color: frameAccent.accent }}
                  >
                    {show.className}
                  </span>
                  <h2
                    id="quick-preview-title"
                    className="mt-2 break-words font-display text-2xl font-bold"
                    style={{ color: "var(--pb-text)" }}
                  >
                    {show.title}
                  </h2>
                  <p className="mt-1 break-words text-xs" style={{ color: "var(--pb-muted)" }}>
                    {normalizeNeutralTagline(show.tagline)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup modal pratinjau pementasan"
                  className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded border px-3 text-sm font-semibold transition-colors hover:border-[var(--pb-text)] hover:bg-[var(--pb-surface-strong)] active:bg-[var(--pb-surface-strong)]"
                  style={{ borderColor: "var(--pb-border)", color: "var(--pb-text)" }}
                >
                  Tutup
                </button>
              </div>

              <div className="mt-5 grid gap-6 sm:grid-cols-12">
                {/* Class poster framed inside the user's carved antique baroque frame */}
                <div className="sm:col-span-4">
                  <OrnatePosterFrame
                    posterUrl={show.posterUrl}
                    alt={`Poster ${show.title} oleh ${show.className}`}
                    regionThemeKey={show.regionThemeKey}
                    overlayLabel={{ className: show.className, title: show.title }}
                    className="max-w-[220px]"
                  />
                </div>

                <div className="space-y-4 sm:col-span-8">
                  <p className="text-sm leading-relaxed" style={{ color: "var(--pb-text)" }}>
                    {show.synopsisShort}
                  </p>
                  <p className="text-xs font-semibold" style={{ color: frameAccent.accent }}>
                    {show.scheduleLabel} · {show.durationLabel}
                  </p>
                  <TrailerFacade
                    trailerUrl={show.trailerUrl}
                    showTitle={show.title}
                    posterUrl={show.posterUrl}
                  />
                </div>
              </div>

              <div
                className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
                style={{ borderColor: "var(--pb-hairline)" }}
              >
                <Link
                  href={`/pementasan/${show.slug}`}
                  onClick={onClose}
                  className="pb-btn-secondary text-sm no-underline"
                >
                  Lihat Detail Penuh
                </Link>
                {onSelectSupport ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSupport(show.id);
                      onClose();
                    }}
                    className="pb-btn-primary text-sm"
                  >
                    Pilih Dukungan untuk {show.className}
                  </button>
                ) : showTicketCta ? (
                  <Link
                    href={`/pesan?kelas=${encodeURIComponent(show.slug)}`}
                    onClick={onClose}
                    className="pb-btn-primary text-sm no-underline"
                  >
                    Pesan Tiket untuk Dukung {show.className}
                  </Link>
                ) : null}
              </div>
            </div>
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
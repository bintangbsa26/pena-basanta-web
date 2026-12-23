"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useSmoothScroll } from "@/components/motion/MotionSmoothProvider";
import { ThemeAwareImage } from "@/components/media/ThemeAwareMedia";
import { MenuGlyph, SunMoonGlyph, TicketGlyph } from "@/components/icons/StageIcons";
import type { EventMeta, EventPhase } from "@/types/domain";

interface SiteHeaderProps {
  eventMeta: EventMeta;
  eventPhase: EventPhase;
}

export function SiteHeader({ eventMeta, eventPhase }: SiteHeaderProps) {
  const pathname = usePathname();
  const { theme, canToggle, toggleTheme } = useTheme();
  const { scrollTo } = useSmoothScroll();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const scrollThreadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId: number | null = null;
    const updateProgress = () => {
      rafId = null;
      const el = scrollThreadRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const navLinks: Array<{ href: string; label: string; anchorId?: string }> = [
    { href: "/", label: "Beranda" },
    { href: "/#etalase-pementasan", label: "Pementasan", anchorId: "etalase-pementasan" },
  ];

  if (eventPhase === "SALES" || eventPhase === "SHOWDAY" || eventPhase === "ARCHIVE") {
    navLinks.push({ href: "/lacak", label: "Cek Tiket" });
  }

  const ctaItem =
    eventPhase === "TEASER"
      ? { href: "/#pengingat", label: "Pengingat Tiket", anchorId: "pengingat" }
      : eventPhase === "SALES" || eventPhase === "SHOWDAY"
        ? { href: "/pesan", label: "Pesan Tiket" }
        : null;

  function handleNavClick(e: React.MouseEvent<HTMLAnchorElement>, anchorId?: string) {
    if (anchorId && pathname === "/") {
      e.preventDefault();
      setDrawerOpen(false);
      scrollTo(anchorId);
    } else {
      setDrawerOpen(false);
    }
  }

  return (
    <header className="pb-glass-nav sticky top-0 z-40">
      {/* Plain solid subtle accent top bar */}
      <div className="pb-batik-spectrum-bar" aria-hidden="true" />

      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 py-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(3.5rem,env(safe-area-inset-left))] lg:pr-[max(3.5rem,env(safe-area-inset-right))]">
        {/* Left: Theme-Aware Sculpted Medallion Emblem + Editorial Serif Wordmark */}
        <Link
          href="/"
          className="flex min-h-[44px] min-w-0 items-center gap-3 text-left no-underline transition-colors hover:text-[var(--pb-accent)]"
          translate="no"
        >
          {eventMeta.logo_url ? (
            <img
              src={eventMeta.logo_url}
              alt={eventMeta.event_name}
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-full object-contain"
            />
          ) : (
            <span
              aria-hidden="true"
              className="pb-glass-pill flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full p-0.5"
            >
              <ThemeAwareImage
                lightSrc="/artwork/medallion-light.webp"
                darkSrc="/artwork/medallion-dark.webp"
                alt=""
                ariaHidden
                width={40}
                height={40}
                className="h-full w-full rounded-full"
                imgClassName="h-full w-full rounded-full object-cover"
              />
            </span>
          )}
          <span
            className="min-w-0 truncate font-display text-2xl font-bold tracking-tight sm:text-[1.65rem]"
            style={{ color: "var(--pb-text)" }}
          >
            {eventMeta.event_name}
          </span>
        </Link>

        {/* Center: Active Phase Routes Only (Zero empty search, buyer login, or shopping cart icons) */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-6 md:flex">
          {navLinks.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : item.href.startsWith("/#")
                  ? pathname.startsWith("/pementasan")
                  : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.anchorId)}
                aria-current={isActive ? "page" : undefined}
                className="relative inline-flex min-h-[44px] items-center px-1 text-sm font-semibold no-underline underline-offset-4 transition-colors hover:text-[var(--pb-text)] hover:underline"
                style={{
                  color: isActive ? "var(--pb-text)" : "var(--pb-muted)",
                }}
              >
                <span>{item.label}</span>
                {isActive ? (
                  <m.span
                    layoutId="pb-active-nav-underline"
                    aria-hidden="true"
                    transition={{ type: "spring", stiffness: 320, damping: 28 }}
                    className="absolute inset-x-0 bottom-1.5 h-[2.5px] rounded-full"
                    style={{ backgroundColor: "var(--pb-cta-bg)" }}
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Right: Primary Contrast CTA + Theme Mode Toggle */}
        <div className="hidden items-center gap-2.5 md:flex">
          {ctaItem ? (
            <Link
              href={ctaItem.href}
              onClick={(e) => handleNavClick(e, ctaItem.anchorId)}
              className="pb-btn-primary text-sm no-underline"
            >
              <TicketGlyph className="h-4 w-4" />
              <span>{ctaItem.label}</span>
            </Link>
          ) : null}

          {canToggle ? (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark"
                  ? "Ganti ke mode Krem Lontar (terang)"
                  : "Ganti ke mode Kayu Panggung (gelap)"
              }
              title={theme === "dark" ? "Mode Terang (Krem Lontar)" : "Mode Gelap (Kayu Panggung)"}
              className="pb-glass-pill inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors"
              style={{
                color: "var(--pb-text)",
              }}
            >
              <SunMoonGlyph dark={theme === "dark"} className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        {/* Mobile triggers */}
        <div className="flex items-center gap-2 md:hidden">
          {canToggle ? (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
              className="pb-glass-pill inline-flex h-11 w-11 items-center justify-center rounded-xl"
              style={{
                color: "var(--pb-text)",
              }}
            >
              <SunMoonGlyph dark={theme === "dark"} className="h-5 w-5" />
            </button>
          ) : null}
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={drawerOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            onClick={() => setDrawerOpen((o) => !o)}
            className="pb-glass-pill inline-flex h-11 w-11 items-center justify-center rounded-xl"
            style={{
              color: "var(--pb-text)",
            }}
          >
            <MenuGlyph open={drawerOpen} className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Smooth Mobile Drawer (transform + opacity only, overscroll contained) */}
      <AnimatePresence initial={false}>
        {drawerOpen ? (
          <m.nav
            id="mobile-nav-drawer"
            aria-label="Navigasi seluler"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="pb-glass-panel pb-modal-scroll max-h-[calc(100dvh-5rem)] overflow-y-auto border-t md:hidden"
          >
            <div className="flex flex-col gap-1.5 px-4 py-4">
              {navLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.anchorId)}
                  className="flex min-h-[44px] items-center rounded px-3 text-base font-semibold no-underline"
                  style={{ color: "var(--pb-text)" }}
                >
                  {item.label}
                </Link>
              ))}
              {ctaItem ? (
                <Link
                  href={ctaItem.href}
                  onClick={(e) => handleNavClick(e, ctaItem.anchorId)}
                  className="pb-btn-primary mt-2 w-full text-center text-sm no-underline"
                >
                  <TicketGlyph className="h-4 w-4" />
                  <span>{ctaItem.label}</span>
                </Link>
              ) : null}
            </div>
          </m.nav>
        ) : null}
      </AnimatePresence>

      {/* Benang Emas Songket liquid-gold reading progress thread */}
      <div className="pb-scroll-thread-track" aria-hidden="true">
        <div ref={scrollThreadRef} className="pb-scroll-thread-fill" />
      </div>
    </header>
  );
}

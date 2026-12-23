"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type LenisType from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface SmoothScrollContextValue {
  scrollTo: (target: string | HTMLElement, offset?: number) => void;
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  scrollTo: () => {},
});

export function useSmoothScroll(): SmoothScrollContextValue {
  return useContext(SmoothScrollContext);
}

/**
 * Synchronized Lenis + GSAP ScrollTrigger + Framer Motion (UI/UX Pro Max) Runtime Provider:
 * - Dynamically loads Lenis strictly on the client so SSR never bundles browser-only wheel code.
 * - Drives Lenis on public editorial routes via `gsap.ticker` with `lagSmoothing(0)` so
 *   Lenis inertia scrolling and GSAP ScrollTrigger progress stay frame-locked with zero jitter.
 * - Automatically disables Lenis on `/admin` and `/loket` (high-speed operational forms)
 *   and whenever `prefers-reduced-motion: reduce` is active.
 */
export function MotionSmoothProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const lenisRef = useRef<LenisType | null>(null);

  const isOperationalRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/loket");

  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || isOperationalRoute) {
      lenisRef.current?.destroy();
      lenisRef.current = null;
      const timer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
      return () => window.clearTimeout(timer);
    }

    let disposed = false;
    let instance: LenisType | null = null;
    let onTick: ((time: number) => void) | null = null;
    let refreshId: number | null = null;

    void import("lenis").then(({ default: Lenis }) => {
      if (disposed) return;

      instance = new Lenis({
        autoRaf: false,
        lerp: 0.085,
        duration: 1.15,
        smoothWheel: true,
        wheelMultiplier: 0.92,
        touchMultiplier: 1.35,
        syncTouch: false,
      });

      lenisRef.current = instance;
      instance.on("scroll", ScrollTrigger.update);

      onTick = (time: number) => {
        instance?.raf(time * 1000);
      };
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);

      refreshId = window.setTimeout(() => {
        ScrollTrigger.refresh();
      }, 180);
    });

    return () => {
      disposed = true;
      if (refreshId !== null) window.clearTimeout(refreshId);
      if (onTick) gsap.ticker.remove(onTick);
      if (instance) {
        instance.destroy();
        if (lenisRef.current === instance) {
          lenisRef.current = null;
        }
      }
    };
  }, [pathname, isOperationalRoute]);

  const scrollTo = useCallback((target: string | HTMLElement, offset = -84) => {
    if (typeof window === "undefined") return;
    const element =
      typeof target === "string"
        ? document.getElementById(target.replace(/^#/, "")) ??
          document.querySelector<HTMLElement>(target)
        : target;

    if (!element) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lenisRef.current && !prefersReduced) {
      lenisRef.current.scrollTo(element, {
        offset,
        duration: 1.1,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      });
      return;
    }

    const top = element.getBoundingClientRect().top + window.scrollY + offset;
    window.scrollTo({
      top: Math.max(0, top),
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, []);

  return (
    <SmoothScrollContext.Provider value={{ scrollTo }}>
      <MotionConfig
        reducedMotion="user"
        transition={{ type: "spring", stiffness: 280, damping: 26, mass: 0.85 }}
      >
        <LazyMotion features={domAnimation} strict>
          {children}
        </LazyMotion>
      </MotionConfig>
    </SmoothScrollContext.Provider>
  );
}

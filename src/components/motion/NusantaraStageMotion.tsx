"use client";

import React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

/**
 * Hero entrance & Lenis-synced depth parallax choreography (UI/UX Pro Max + GSAP):
 * - Hero background artwork is NEVER hidden on mount so LCP paints immediately.
 * - Semi-liquid glass hero panel & editorial items settle with fluid `expo.out` physics.
 * - Gentle Lenis-synchronized vertical parallax on `[data-gsap='hero-parallax']`.
 */
export function useStageHeroGsap(scopeRef: React.RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      if (typeof window === "undefined" || !scopeRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const q = gsap.utils.selector(scopeRef.current);
      const tl = gsap.timeline({ defaults: { ease: "expo.out" } });

      const glassPanels = q("[data-gsap='hero-glass']");
      if (glassPanels.length > 0) {
        tl.fromTo(
          glassPanels,
          { opacity: 0, y: 18, scale: 0.985 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.68,
            clearProps: "transform",
          },
          0.02
        );
      }

      const heroItems = q("[data-gsap='hero-item']");
      if (heroItems.length > 0) {
        tl.fromTo(
          heroItems,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.56,
            stagger: 0.06,
            clearProps: "transform",
          },
          0.08
        );
      }

      const ribbons = q("[data-gsap='hero-ribbon']");
      if (ribbons.length > 0) {
        tl.fromTo(
          ribbons,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.55,
            transformOrigin: "left center",
            clearProps: "transform",
          },
          0.04
        );
      }

      const parallaxLayers = q("[data-gsap='hero-parallax']");
      if (parallaxLayers.length > 0) {
        gsap.to(parallaxLayers, {
          yPercent: 9,
          ease: "none",
          scrollTrigger: {
            trigger: scopeRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.85,
          },
        });
      }
    },
    { scope: scopeRef }
  );
}

/**
 * Scroll-reveal choreography synchronized with Lenis + ScrollTrigger (GPU transform & opacity only):
 * - Fluid `expo.out` liquid-glass card & poster-frame batch reveals (`once: true`).
 * - Subtle depth parallax on story backdrop (`[data-gsap='story-parallax']`).
 * - Sculpted medallion scale-in (`[data-gsap='medallion-reveal']`).
 * - Barometer progress bar liquid fill (`[data-gsap-bar]`).
 */
export function useNusantaraScrollScene(
  scopeRef: React.RefObject<HTMLElement | null>,
  deps: unknown[] = []
) {
  useGSAP(
    () => {
      if (typeof window === "undefined" || !scopeRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const q = gsap.utils.selector(scopeRef.current);

      const revealTargets = q("[data-gsap-reveal]");
      if (revealTargets.length > 0) {
        gsap.set(revealTargets, { opacity: 0, y: 20, scale: 0.985 });
        ScrollTrigger.batch(revealTargets, {
          once: true,
          start: "top 90%",
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.64,
              stagger: 0.065,
              ease: "expo.out",
              overwrite: "auto",
              clearProps: "transform",
            });
          },
        });
      }

      const storyBgs = q("[data-gsap='story-parallax']");
      storyBgs.forEach((bg) => {
        gsap.fromTo(
          bg,
          { yPercent: -5 },
          {
            yPercent: 6,
            ease: "none",
            scrollTrigger: {
              trigger: bg.parentElement ?? bg,
              start: "top bottom",
              end: "bottom top",
              scrub: 1,
            },
          }
        );
      });

      const medallions = q("[data-gsap='medallion-reveal']");
      medallions.forEach((med) => {
        gsap.fromTo(
          med,
          { opacity: 0, scale: 0.9, rotate: -4 },
          {
            opacity: 1,
            scale: 1,
            rotate: 0,
            duration: 0.72,
            ease: "expo.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: med,
              start: "top 90%",
              once: true,
            },
          }
        );
      });

      const mandalas = q("[data-gsap='mandala-spin']");
      mandalas.forEach((el) => {
        const dir = el.getAttribute("data-spin-dir") === "-1" ? -1 : 1;
        gsap.fromTo(
          el,
          { rotate: dir * -32, y: -10 },
          {
            rotate: dir * 124,
            y: 10,
            ease: "none",
            scrollTrigger: {
              trigger: el.parentElement ?? el,
              start: "top bottom",
              end: "bottom top",
              scrub: 1.15,
            },
          }
        );
      });

      /* Javanese Wayang / Gunungan kelir curtain sway on scroll */
      const wayangs = q("[data-gsap='wayang-sway']");
      wayangs.forEach((el) => {
        const dir = el.getAttribute("data-spin-dir") === "-1" ? -1 : 1;
        gsap.fromTo(
          el,
          { rotate: dir * -5, y: 18, scale: 0.94 },
          {
            rotate: dir * 5,
            y: -18,
            scale: 1.04,
            ease: "none",
            scrollTrigger: {
              trigger: el.parentElement ?? el,
              start: "top bottom",
              end: "bottom top",
              scrub: 1.3,
            },
          }
        );
      });

      /* Smooth entrance reveal of Left & Right Batik side rails below the full-width Hero */
      const railWraps = q("[data-gsap='rail-reveal']");
      railWraps.forEach((rail) => {
        const isLeft = rail.getAttribute("data-rail-side") === "left";
        gsap.fromTo(
          rail,
          { opacity: 0.15, x: isLeft ? -20 : 20 },
          {
            opacity: 1,
            x: 0,
            duration: 0.75,
            ease: "expo.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: rail,
              start: "top 92%",
              once: true,
            },
          }
        );
      });

      /* Subtle counter-parallax drift on outer Batik side rails */
      const rails = q("[data-gsap='rail-drift']");
      rails.forEach((rail) => {
        const isLeft = rail.getAttribute("data-rail-side") === "left";
        gsap.fromTo(
          rail,
          { y: isLeft ? -44 : 44 },
          {
            y: isLeft ? 44 : -44,
            ease: "none",
            scrollTrigger: {
              trigger: rail.parentElement ?? document.body,
              start: "top bottom",
              end: "bottom top",
              scrub: 1.4,
            },
          }
        );
      });

      const wings = q("[data-gsap='divider-wing']");
      wings.forEach((wing) => {
        gsap.fromTo(
          wing,
          { scaleX: 0.2, opacity: 0.3 },
          {
            scaleX: 1,
            opacity: 1,
            duration: 0.6,
            ease: "expo.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: wing,
              start: "top 92%",
              once: true,
            },
          }
        );
      });

      const bars = q("[data-gsap-bar]");
      if (bars.length > 0) {
        gsap.fromTo(
          bars,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.85,
            stagger: 0.08,
            ease: "expo.out",
            transformOrigin: "left center",
            scrollTrigger: {
              trigger: bars[0],
              start: "top 92%",
              once: true,
            },
          }
        );
      }
    },
    { scope: scopeRef, dependencies: deps }
  );
}

/**
 * Pass-through wrapper preserved for API compatibility with ShowDetailClient & other routes.
 */
export function MagneticStageWrap({
  children,
  className = "inline-flex",
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

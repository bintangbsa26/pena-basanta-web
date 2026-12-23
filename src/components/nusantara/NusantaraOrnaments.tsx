import React from "react";
import { ThemeAwareImage } from "@/components/media/ThemeAwareMedia";
import type { MotifIntensity, MotifPattern } from "@/types/domain";

/**
 * Nusantara Editorial Ornament System powered by authentic Pinterest/Wikimedia & user-uploaded motifs:
 * - 6 distinct transparent Light/Dark heritage ornaments (Mandala, Kawung, Bunga Soga, Gunungan, Kayon, Wayang)
 * - Cropped Left & Right Batik side border strips with subtle vertical parallax
 * - Horizontal Left-Right section seam placement (max 1 or 2 side-by-side, NEVER stacked vertically)
 */

export type NusantaraOrnamentKind =
  | "mandala"
  | "kawung"
  | "bunga_soga"
  | "gunungan"
  | "kayon"
  | "wayang";

const ORNAMENT_ASSETS: Record<
  NusantaraOrnamentKind,
  {
    light: string;
    dark: string;
    motion: "mandala-spin" | "wayang-sway";
    defaultSize: string;
  }
> = {
  mandala: {
    light: "/artwork/batik-mandala-light.webp",
    dark: "/artwork/batik-mandala-dark.webp",
    motion: "mandala-spin",
    defaultSize: "h-44 w-44 sm:h-52 sm:w-52 lg:h-60 lg:w-60",
  },
  kawung: {
    light: "/artwork/ornament-kawung-light.webp",
    dark: "/artwork/ornament-kawung-dark.webp",
    motion: "mandala-spin",
    defaultSize: "h-44 w-44 sm:h-52 sm:w-52 lg:h-56 lg:w-56",
  },
  bunga_soga: {
    light: "/artwork/ornament-bunga-soga-light.webp",
    dark: "/artwork/ornament-bunga-soga-dark.webp",
    motion: "mandala-spin",
    defaultSize: "h-44 w-44 sm:h-52 sm:w-52 lg:h-56 lg:w-56",
  },
  gunungan: {
    light: "/artwork/ornament-gunungan-light.webp",
    dark: "/artwork/ornament-gunungan-dark.webp",
    motion: "wayang-sway",
    defaultSize: "h-48 w-32 sm:h-56 sm:w-36 lg:h-64 lg:w-44",
  },
  kayon: {
    light: "/artwork/ornament-kayon-light.webp",
    dark: "/artwork/ornament-kayon-dark.webp",
    motion: "wayang-sway",
    defaultSize: "h-44 w-44 sm:h-52 sm:w-52 lg:h-60 lg:w-60",
  },
  wayang: {
    light: "/artwork/ornament-wayang-light.webp",
    dark: "/artwork/ornament-wayang-dark.webp",
    motion: "wayang-sway",
    defaultSize: "h-48 w-36 sm:h-56 sm:w-44 lg:h-64 lg:w-48",
  },
};

export function CornerFiligree({
  position,
  color = "var(--pb-accent)",
  className = "h-8 w-8",
  dataGsap,
}: {
  position: "tl" | "tr" | "bl" | "br";
  color?: string;
  className?: string;
  colorful?: boolean;
  dataGsap?: string;
}) {
  const posClass = {
    tl: "left-2.5 top-2.5 border-l border-t rounded-tl-md",
    tr: "right-2.5 top-2.5 border-r border-t rounded-tr-md",
    bl: "left-2.5 bottom-2.5 border-l border-b rounded-bl-md",
    br: "right-2.5 bottom-2.5 border-r border-b rounded-br-md",
  }[position];

  return (
    <span
      aria-hidden="true"
      data-gsap={dataGsap}
      className={`pointer-events-none absolute select-none opacity-65 ${posClass} ${className}`}
      style={{ borderColor: color }}
    />
  );
}

export function FourCornerFiligrees({
  color = "var(--pb-accent)",
  sizeClass = "h-6 w-6 sm:h-8 sm:w-8",
  colorful = false,
  dataGsap,
}: {
  color?: string;
  sizeClass?: string;
  colorful?: boolean;
  dataGsap?: string;
}) {
  return (
    <>
      <CornerFiligree position="tl" color={color} className={sizeClass} colorful={colorful} dataGsap={dataGsap} />
      <CornerFiligree position="tr" color={color} className={sizeClass} colorful={colorful} dataGsap={dataGsap} />
      <CornerFiligree position="bl" color={color} className={sizeClass} colorful={colorful} dataGsap={dataGsap} />
      <CornerFiligree position="br" color={color} className={sizeClass} colorful={colorful} dataGsap={dataGsap} />
    </>
  );
}

/**
 * Clean solid architectural accent trim (plain solid bar).
 */
export function ColorfulBatikRibbon({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-[3px] w-full select-none ${className}`}
      style={{ backgroundColor: "var(--pb-topbar-solid)" }}
    />
  );
}

/**
 * Single scroll-animated Nusantara ornament (supports all 6 Pinterest/Wikimedia heritage motifs).
 */
export function ScrollBatikMandala({
  kind = "mandala",
  side = "right",
  direction = 1,
  sizeClass,
  className = "",
}: {
  kind?: NusantaraOrnamentKind;
  side?: "left" | "right" | "center";
  direction?: 1 | -1;
  sizeClass?: string;
  className?: string;
}) {
  const spec = ORNAMENT_ASSETS[kind];
  const posClass =
    side === "left"
      ? "-left-12 sm:-left-16 lg:-left-20"
      : side === "right"
        ? "-right-12 sm:-right-16 lg:-right-20"
        : "left-1/2 -translate-x-1/2";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute z-0 select-none ${posClass} ${className}`}
    >
      <div
        data-gsap={spec.motion}
        data-spin-dir={String(direction)}
        className={`relative will-change-transform ${sizeClass ?? spec.defaultSize}`}
        style={{ opacity: 0.23 }}
      >
        <ThemeAwareImage
          lightSrc={spec.light}
          darkSrc={spec.dark}
          alt=""
          ariaHidden
          width={512}
          height={512}
          loading="lazy"
          className="h-full w-full"
          imgClassName="h-full w-full object-contain"
        />
      </div>
    </div>
  );
}

/**
 * Shadowed horizontal section divider strip + optional horizontal seam ornaments
 * (max 1 ornament OR 2 symmetrical Left & Right ornaments on the exact same horizontal line).
 */
export function SectionSeamOrnaments({
  left,
  right,
  withDividerShadow = true,
  offsetBelowTop = false,
}: {
  left?: NusantaraOrnamentKind;
  right?: NusantaraOrnamentKind;
  withDividerShadow?: boolean;
  offsetBelowTop?: boolean;
}) {
  const vPosClass = offsetBelowTop ? "top-6 sm:top-8" : "-translate-y-1/2";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-[5] select-none"
    >
      {withDividerShadow ? <div className="pb-section-divider-shadow" /> : null}
      <div className="relative h-0 w-full">
        {left ? (
          <ScrollBatikMandala
            kind={left}
            side="left"
            direction={1}
            className={vPosClass}
          />
        ) : null}
        {right ? (
          <ScrollBatikMandala
            kind={right}
            side="right"
            direction={-1}
            className={vPosClass}
          />
        ) : null}
      </div>
    </div>
  );
}

export function EditorialSectionHeader({
  id,
  title,
  subtitle,
  action,
  accentColor,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  accentColor?: string;
}) {
  const tone = accentColor ?? "var(--pb-accent)";

  return (
    <div className="mb-8 text-center sm:mb-10">
      <div className="relative flex items-center justify-center gap-3 sm:gap-5">
        <span
          aria-hidden="true"
          data-gsap="divider-wing"
          className="hidden h-px flex-1 origin-right sm:block"
          style={{ backgroundColor: "var(--pb-hairline)" }}
        />
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rotate-45"
          style={{ backgroundColor: tone }}
        />
        <h2
          id={id}
          className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-[2.2rem]"
          style={{ color: "var(--pb-text)" }}
        >
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rotate-45"
          style={{ backgroundColor: tone }}
        />
        <span
          aria-hidden="true"
          data-gsap="divider-wing"
          className="hidden h-px flex-1 origin-left sm:block"
          style={{ backgroundColor: "var(--pb-hairline)" }}
        />
      </div>
      {subtitle ? (
        <p
          className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed sm:text-base"
          style={{ color: "var(--pb-muted)" }}
        >
          {subtitle}
        </p>
      ) : null}
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  );
}

/**
 * Scroll-animated Circular Batik Medallion flanking the festival introduction spread.
 * Pairs two distinct motifs: Pinterest Batik Soga Floral (left) & Circular Batik Mandala (right).
 */
export function HeritageCircularMedallion({
  variant = "kawung",
  className = "h-36 w-36 xl:h-44 xl:w-44",
  dataGsap = "mandala-spin",
}: {
  variant?: "kawung" | "gunungan";
  className?: string;
  dataGsap?: string;
}) {
  const dir = variant === "kawung" ? "1" : "-1";
  const lightSrc =
    variant === "kawung"
      ? "/artwork/ornament-bunga-soga-light.webp"
      : "/artwork/batik-mandala-light.webp";
  const darkSrc =
    variant === "kawung"
      ? "/artwork/ornament-bunga-soga-dark.webp"
      : "/artwork/batik-mandala-dark.webp";

  return (
    <div
      aria-hidden="true"
      className={`pb-glass-card relative shrink-0 overflow-hidden rounded-full p-2.5 select-none ${className}`}
    >
      <div
        data-gsap={dataGsap}
        data-spin-dir={dir}
        className="h-full w-full will-change-transform"
      >
        <ThemeAwareImage
          lightSrc={lightSrc}
          darkSrc={darkSrc}
          alt=""
          ariaHidden
          width={512}
          height={512}
          loading="lazy"
          className="h-full w-full"
          imgClassName="h-full w-full object-contain"
        />
      </div>
    </div>
  );
}

/**
 * Left & Right Desktop Vertical Batik Side-Border Rails (>=1024px only).
 * Cropped directly from the LEFT and RIGHT outer batik strips of the user's uploaded artwork,
 * tiled vertically with automatic Light <-> Dark theme crossfade and subtle Lenis-synced drift.
 */
function VerticalOrnamentRail({
  side,
  pattern,
  intensity,
}: {
  side: "left" | "right";
  pattern: MotifPattern;
  intensity: MotifIntensity;
}) {
  const opacity = pattern === "none" ? 0 : intensity === "medium" ? 0.96 : 0.9;
  const borderSide = side === "left" ? "border-r-2 pb-rail-left-depth" : "border-l-2 pb-rail-right-depth";
  const lightRailUrl =
    side === "left"
      ? "/artwork/side-rail-left-light.webp"
      : "/artwork/side-rail-right-light.webp";
  const darkRailUrl =
    side === "left"
      ? "/artwork/side-rail-left-dark.webp"
      : "/artwork/side-rail-right-dark.webp";

  return (
    <aside
      aria-hidden="true"
      data-gsap="rail-reveal"
      data-rail-side={side}
      className={`relative hidden shrink-0 overflow-hidden select-none lg:block lg:w-12 xl:w-16 ${borderSide}`}
      style={{
        borderColor: "var(--pb-hairline)",
        backgroundColor: "var(--pb-surface)",
      }}
    >
      {pattern !== "none" ? (
        <div
          data-gsap="rail-drift"
          data-rail-side={side}
          className="absolute inset-x-0 -top-24 -bottom-24 will-change-transform"
          style={{ opacity }}
        >
          <div
            className="pb-theme-img-light absolute inset-0"
            style={{
              backgroundImage: `url('${lightRailUrl}')`,
              backgroundRepeat: "repeat-y",
              backgroundSize: "100% auto",
              backgroundPosition: side === "left" ? "left top" : "right top",
            }}
          />
          <div
            className="pb-theme-img-dark absolute inset-0"
            style={{
              backgroundImage: `url('${darkRailUrl}')`,
              backgroundRepeat: "repeat-y",
              backgroundSize: "100% auto",
              backgroundPosition: side === "left" ? "left top" : "right top",
            }}
          />
        </div>
      ) : null}
    </aside>
  );
}

export function EditorialPageFrame({
  pattern,
  intensity = "subtle",
  children,
}: {
  pattern: MotifPattern;
  intensity?: MotifIntensity;
  children: React.ReactNode;
}) {
  return (
    <div className="pb-paper-canvas w-full">
      <div className="mx-auto flex w-full max-w-[1440px] items-stretch">
        <VerticalOrnamentRail side="left" pattern={pattern} intensity={intensity} />
        <div className="min-w-0 flex-1 overflow-x-clip">{children}</div>
        <VerticalOrnamentRail side="right" pattern={pattern} intensity={intensity} />
      </div>
    </div>
  );
}

/**
 * Diverse Nusantara Ornament watermarks in Dark Footer corners (Kayon left, Kawung right).
 */
export function FooterCornerFlourish({
  side,
}: {
  side: "left" | "right";
}) {
  const src =
    side === "left"
      ? "/artwork/ornament-kayon-dark.webp"
      : "/artwork/ornament-kawung-dark.webp";

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={220}
      height={220}
      loading="lazy"
      className={`pointer-events-none absolute -bottom-12 hidden h-44 w-44 object-contain opacity-24 select-none md:block lg:h-52 lg:w-52 ${
        side === "left" ? "-left-10" : "-right-12"
      }`}
    />
  );
}

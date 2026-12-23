import React from "react";
import type { MotifIntensity, MotifPattern } from "@/types/domain";

interface MotifDividerProps {
  pattern: MotifPattern;
  intensity?: MotifIntensity;
  color?: string;
  colorful?: boolean;
  className?: string;
}

/**
 * Refined architectural hairline divider replacing raw multi-color SVG waves.
 */
export function NusantaraMotifDivider({
  color,
  className = "",
}: MotifDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={`h-[2px] w-full select-none ${className}`}
      style={{
        backgroundColor: color ?? "var(--pb-topbar-solid)",
        opacity: 0.72,
      }}
    />
  );
}

/**
 * Minimal architectural corner accent preserved for API compatibility.
 */
export function BatikCornerMedallion({
  color = "var(--pb-gold)",
  className = "h-6 w-6",
}: {
  color?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block rounded-tl border-l border-t ${className}`}
      style={{ borderColor: color }}
    />
  );
}

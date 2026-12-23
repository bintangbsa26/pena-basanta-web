"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import type { ThemeMode } from "@/types/domain";

type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  theme: ResolvedTheme;
  canToggle: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  canToggle: true,
  toggleTheme: () => {},
});

const STORAGE_KEY = "penbas_theme_v1";

function syncThemeColorMeta(resolved: ResolvedTheme) {
  if (typeof document === "undefined") return;
  const hex = resolved === "dark" ? "#16110D" : "#FAF6EE";
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-pb-theme]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("data-pb-theme", "true");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", hex);
}

export function ThemeProvider({
  themeMode,
  children,
}: {
  themeMode: ThemeMode;
  children: React.ReactNode;
}) {
  const canToggle = themeMode === "USER_TOGGLE";
  const forcedTheme: ResolvedTheme = themeMode === "DARK" ? "dark" : "light";

  const [theme, setTheme] = useState<ResolvedTheme>(forcedTheme);

  useEffect(() => {
    if (!canToggle) {
      document.documentElement.setAttribute("data-theme", forcedTheme);
      syncThemeColorMeta(forcedTheme);
      setTheme(forcedTheme);
      return;
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const initial: ResolvedTheme = saved === "dark" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", initial);
      syncThemeColorMeta(initial);
      setTheme(initial);
    } catch {
      document.documentElement.setAttribute("data-theme", "light");
      syncThemeColorMeta("light");
    }
  }, [canToggle, forcedTheme]);

  const toggleTheme = () => {
    if (!canToggle) return;
    setTheme((prev) => {
      const next: ResolvedTheme = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      syncThemeColorMeta(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, canToggle, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

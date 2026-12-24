"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuGlyph, SunMoonGlyph } from "@/components/icons/StageIcons";
import { useTheme } from "@/components/theme/ThemeProvider";

interface AdminShellProps {
  user: { id: string; fullName: string; email: string };
  children: React.ReactNode;
}

const NAV_GROUPS = [
  {
    groupLabel: "Operasional Acara",
    items: [
      { href: "/admin", label: "Ringkasan & 4 Fase", short: "R4" },
      { href: "/admin/orders", label: "Pesanan & Verifikasi", short: "PV" },
      { href: "/admin/payment", label: "Sistem Pembayaran", short: "SP" },
      { href: "/admin/tickets", label: "Tiket & Kuota Sesi", short: "TK" },
    ],
  },
  {
    groupLabel: "Konten & Tampilan Depan",
    items: [
      { href: "/admin/cms", label: "CMS & Tema Nusantara", short: "CM" },
      { href: "/admin/shows", label: "Editor 5 Pementasan", short: "5P" },
    ],
  },
  {
    groupLabel: "Keamanan & Audit",
    items: [
      { href: "/admin/security", label: "Akun, Audit & H+30", short: "AU" },
    ],
  },
];

export function AdminShell({ user, children }: AdminShellProps) {
  const pathname = usePathname();
  const { theme, canToggle, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        mobileBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    window.location.assign("/masuk");
  }

  const renderNavContent = (isCompact: boolean) => (
    <nav aria-label="Menu Super Admin" className="space-y-6">
      {NAV_GROUPS.map((group) => (
        <div key={group.groupLabel}>
          {!isCompact ? (
            <p className="mb-2 px-3 text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
              {group.groupLabel}
            </p>
          ) : null}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    className="flex min-h-[44px] items-center gap-3 rounded-lg border px-3 py-2 text-sm no-underline transition-colors"
                    style={{
                      borderColor: active ? "var(--pb-accent)" : "transparent",
                      backgroundColor: active ? "var(--pb-bg)" : "transparent",
                      color: active ? "var(--pb-text)" : "var(--pb-muted)",
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border text-xs font-bold"
                      style={{
                        borderColor: active ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                        color: active ? "var(--pb-accent)" : "var(--pb-muted)",
                      }}
                    >
                      {item.short}
                    </span>
                    {!isCompact ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="border-t pt-4 space-y-1" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <Link
          href="/loket"
          className="flex min-h-[44px] items-center gap-3 rounded px-3 text-sm font-semibold no-underline"
          style={{ color: "var(--pb-accent)" }}
        >
          <span>{isCompact ? "LK" : "Buka Panel Loket Hari-H"}</span>
        </Link>
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-3 rounded px-3 text-sm no-underline"
          style={{ color: "var(--pb-text)" }}
        >
          <span>{isCompact ? "WB" : "Lihat Halaman Publik"}</span>
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" style={{ backgroundColor: "var(--pb-bg)", color: "var(--pb-text)" }}>
      {/* Mobile Header */}
      <header
        className="flex items-center justify-between border-b px-4 py-3 lg:hidden"
        style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}
      >
        <Link href="/admin" className="font-display text-lg font-bold no-underline" style={{ color: "var(--pb-text)" }}>
          Admin Pena Basanta
        </Link>
        <div className="flex items-center gap-2">
          {canToggle ? (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Ganti tema terang/gelap"
              className="inline-flex h-11 w-11 items-center justify-center rounded border"
              style={{ borderColor: "var(--pb-border)" }}
            >
              <SunMoonGlyph dark={theme === "dark"} className="h-5 w-5" />
            </button>
          ) : null}
          <button
            ref={mobileBtnRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Tutup menu admin" : "Buka menu admin"}
            onClick={() => setMobileOpen((o) => !o)}
            className="inline-flex h-11 w-11 items-center justify-center rounded border"
            style={{ borderColor: "var(--pb-border)" }}
          >
            <MenuGlyph open={mobileOpen} className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          className="border-b px-4 py-4 lg:hidden"
          style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}
        >
          {renderNavContent(false)}
          <button type="button" onClick={handleLogout} className="pb-btn-secondary mt-4 w-full text-sm">
            Keluar ({user.fullName})
          </button>
        </div>
      ) : null}

      {/* Desktop Sidebar Rail */}
      <aside
        className={`hidden shrink-0 flex-col justify-between border-r ${
          collapsed ? "w-20" : "w-68"
        } lg:flex`}
        style={{
          backgroundColor: "var(--pb-surface)",
          borderColor: "var(--pb-border-subtle)",
        }}
      >
        <div>
          <div className="pb-batik-spectrum-bar" aria-hidden="true" />
          <div className="p-4">
          <div className="mb-6 flex items-center justify-between gap-2 px-2">
            {!collapsed ? (
              <div className="min-w-0">
                <p className="font-display text-xl font-bold truncate">Pena Basanta</p>
                <p className="text-xs truncate" style={{ color: "var(--pb-muted)" }}>
                  Super Admin CMS
                </p>
              </div>
            ) : null}
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Perlebar panel navigasi" : "Ciutkan panel navigasi"}
              onClick={() => setCollapsed((c) => !c)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border text-xs font-bold"
              style={{ borderColor: "var(--pb-border)" }}
            >
              {collapsed ? "»" : "«"}
            </button>
          </div>
          {renderNavContent(collapsed)}
          </div>
        </div>

        <div className="mt-8 border-t p-4 space-y-2" style={{ borderColor: "var(--pb-border-subtle)" }}>
          {!collapsed ? (
            <p className="px-2 text-xs truncate" style={{ color: "var(--pb-muted)" }}>
              {user.fullName}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            {canToggle ? (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Ganti tema terang/gelap"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border"
                style={{ borderColor: "var(--pb-border)" }}
              >
                <SunMoonGlyph dark={theme === "dark"} className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleLogout}
              className="pb-btn-secondary flex-1 text-xs"
            >
              {collapsed ? "Out" : "Keluar"}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

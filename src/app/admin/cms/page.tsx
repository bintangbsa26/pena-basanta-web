"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { validateThemeTokensContrast } from "@/lib/security/wcag";
import { AlertTriGlyph, CheckSealGlyph } from "@/components/icons/StageIcons";
import {
  PALETTE_PRESETS,
  VALID_INTERNAL_ROUTES,
  type EventMeta,
  type EventPhase,
  type FontPairKey,
  type MotifIntensity,
  type MotifPattern,
  type PalettePresetKey,
  type SectionContent,
  type ThemeMode,
  type ThemeTokens,
} from "@/types/domain";

const PHASE_OPTIONS: Array<{ key: EventPhase; label: string; desc: string }> = [
  { key: "TEASER", label: "Fase 1: Teaser", desc: "Countdown rilis tiket, pratinjau 5 pementasan, & form pengingat (tanpa tombol beli tiket)" },
  { key: "SALES", label: "Fase 2: Penjualan", desc: "Pemesanan tiket aktif & barometer dukungan kelas" },
  { key: "SHOWDAY", label: "Fase 3: Hari-H", desc: "Info pengambilan tiket di loket naik ke atas & Digital Playbill" },
  { key: "ARCHIVE", label: "Fase 4: Dokumentasi & Arsip", desc: "Hanya dokumentasi, penjelasan arsip, 5 pementasan, & statistik akhir (info pembelian tiket disembunyikan)" },
];

function isoToWibLocal(iso: string | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  // Shift UTC ms by +7 hours (WIB) and format YYYY-MM-DDTHH:mm
  const wib = new Date(ms + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16);
}

function wibLocalToIso(localVal: string): string {
  const clean = localVal.trim();
  if (!clean) return "";
  // Expect YYYY-MM-DDTHH:mm -> store explicit WIB +07:00 ISO string
  return clean.length === 16 ? `${clean}:00+07:00` : `${clean}+07:00`;
}

function formatWibPreview(iso: string | undefined): string {
  if (!iso) return "Belum diatur";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "Format tanggal belum valid";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(ms)) + " WIB";
}

interface CmsSection {
  id: string;
  sectionKey: string;
  sortOrder: number;
  isVisible: boolean;
  contentDraft: SectionContent;
  contentPublished: SectionContent;
}

const SECTION_LABELS: Record<string, string> = {
  hero: "Hero Panggung Nusantara",
  about: "Pengenalan Festival 5 Kelas",
  posters: "Etalase 5 Poster Pementasan",
  barometer: "Barometer Dukungan 5 Kelas",
  info: "Informasi Hari-H, Loket & Aturan Ruang",
  faq: "FAQ Pena Basanta",
  teaser_reminder: "Form Pengingat Rilis (Fase 1)",
  archive: "Arsip Digital (Fase 4)",
};

export default function AdminCmsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [eventPhase, setEventPhase] = useState<EventPhase>("SALES");
  const [phaseBusy, setPhaseBusy] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("USER_TOGGLE");
  const [themeTokens, setThemeTokens] = useState<ThemeTokens>({
    palette_preset: "lontar_songket",
    motif: "parang",
    motif_intensity: "subtle",
    font_pair: "playfair_jakarta",
  });
  const [eventMeta, setEventMeta] = useState<EventMeta | null>(null);
  const [sections, setSections] = useState<CmsSection[]>([]);
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>("hero");
  const [previewMode, setPreviewMode] = useState<"off" | "desktop" | "mobile" | "split">("off");
  const [previewKey, setPreviewKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/cms", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat data CMS.");
        return;
      }
      if (data.settings) {
        setEventPhase(data.settings.eventPhase ?? "SALES");
        setThemeMode(data.settings.themeMode);
        setThemeTokens(data.settings.themeTokens);
        setEventMeta(data.settings.eventMeta);
      }
      setSections(data.sections ?? []);
    } catch {
      setError("Koneksi ke server terganggu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const liveContrast = useMemo(() => validateThemeTokensContrast(themeTokens), [themeTokens]);

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setSections(copy.map((s, idx) => ({ ...s, sortOrder: idx + 1 })));
  }

  function updateSection(sectionKey: string, patch: Partial<CmsSection>) {
    setSections((prev) =>
      prev.map((s) => (s.sectionKey === sectionKey ? { ...s, ...patch } : s))
    );
  }

  function updateSectionDraft(sectionKey: string, patch: Partial<SectionContent>) {
    setSections((prev) =>
      prev.map((s) =>
        s.sectionKey === sectionKey
          ? { ...s, contentDraft: { ...s.contentDraft, ...patch } }
          : s
      )
    );
  }

  async function uploadMetaImage(field: "logo_url" | "hero_image_url" | "og_image_url", file: File) {
    setUploadingField(field);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", field);
      const res = await fetch("/api/admin/media/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah gambar.");
        return;
      }
      setEventMeta((prev) => (prev ? { ...prev, [field]: data.publicUrl } : prev));
      setNotice("Gambar berhasil diunggah. Jangan lupa tekan Simpan Draft lalu Publikasikan.");
    } catch {
      setError("Gagal mengunggah gambar ke server.");
    } finally {
      setUploadingField(null);
    }
  }

  async function uploadSectionBannerImage(sectionKey: string, file: File) {
    setUploadingField(`section_${sectionKey}_banner`);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", `section_${sectionKey}`);
      const res = await fetch("/api/admin/media/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah gambar latar section.");
        return;
      }
      updateSectionDraft(sectionKey, { banner_image_url: data.publicUrl });
      setNotice("Gambar latar banner cerita berhasil diunggah. Tekan Simpan Draft lalu Publikasikan.");
    } catch {
      setError("Gagal mengunggah gambar ke server.");
    } finally {
      setUploadingField(null);
    }
  }

  async function uploadArchivePhoto(file: File) {
    setUploadingField("section_archive_photo");
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", "archive_doc");
      const res = await fetch("/api/admin/media/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah foto dokumentasi.");
        return;
      }
      const archiveSec = sections.find((s) => s.sectionKey === "archive");
      const existing = archiveSec?.contentDraft.archive_photos ?? [];
      updateSectionDraft("archive", {
        archive_photos: [...existing, { url: data.publicUrl, caption: "" }],
      });
      setNotice("Foto dokumentasi ditambahkan ke galeri arsip. Tekan Simpan Draft lalu Publikasikan.");
    } catch {
      setError("Gagal mengunggah foto dokumentasi ke server.");
    } finally {
      setUploadingField(null);
    }
  }

  async function handlePhaseChange(nextPhase: EventPhase) {
    if (nextPhase === eventPhase) return;
    setPhaseBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/phase", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventPhase: nextPhase }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengubah fase acara.");
      } else {
        setEventPhase(nextPhase);
        setNotice(`Fase acara berhasil diubah ke ${nextPhase}.`);
        setPreviewKey((k) => k + 1);
      }
    } catch {
      setError("Koneksi terganggu saat mengubah fase acara.");
    } finally {
      setPhaseBusy(false);
    }
  }

  async function handleSaveDraft() {
    if (!eventMeta) return;
    if (!liveContrast.valid) {
      setError("Warna tema gagal memenuhi standar kontras WCAG AA (>= 4.5:1). Perbaiki warna terlebih dahulu.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themeMode,
          themeTokens,
          eventMeta,
          sections: sections.map((s, idx) => ({
            sectionKey: s.sectionKey,
            sortOrder: idx + 1,
            isVisible: s.isVisible,
            contentDraft: s.contentDraft,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan draft CMS.");
      } else {
        setNotice(data.message);
        setPreviewKey((k) => k + 1);
      }
    } catch {
      setError("Koneksi terputus saat menyimpan draft.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    if (!liveContrast.valid) {
      setError("Publikasi diblokir: perbaiki pasangan warna yang gagal WCAG AA.");
      return;
    }
    setPublishing(true);
    setError(null);
    setNotice(null);
    try {
      await handleSaveDraft();
      const res = await fetch("/api/admin/cms/publish", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mempublikasikan CMS.");
      } else {
        setNotice(data.message);
        await load();
      }
    } catch {
      setError("Koneksi terputus saat mempublikasikan perubahan.");
    } finally {
      setPublishing(false);
    }
  }

  const activeSection = sections.find((s) => s.sectionKey === selectedSectionKey) ?? sections[0] ?? null;

  if (loading || !eventMeta) {
    return <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat editor Structured CMS &amp; Tema Nusantara…</p>;
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <div>
          <h1 className="font-display text-3xl font-bold">Structured CMS &amp; Tema Nusantara</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
            Ubah teks, urutan section, tema warna, motif Nusantara, dan identitas acara tanpa menyentuh kode serta tetap aman di ponsel dan WCAG AA.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving || !liveContrast.valid}
            onClick={() => void handleSaveDraft()}
            className="pb-btn-secondary text-xs"
          >
            {saving ? "Menyimpan draft…" : "Simpan Draft"}
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "off" ? "mobile" : "off"))}
            className="pb-btn-secondary text-xs"
          >
            {previewMode === "off" ? "Buka Live Preview" : "Tutup Preview"}
          </button>
          <button
            type="button"
            disabled={publishing || !liveContrast.valid}
            onClick={() => void handlePublish()}
            className="pb-btn-primary text-xs"
          >
            {publishing ? "Mempublikasikan…" : "Publikasikan Perubahan"}
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2.5 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}>
          <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start gap-2.5 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-success-bg)", borderColor: "var(--pb-success)", color: "var(--pb-success)" }}>
          <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Live Preview Drawer (Split View / Switcher Desktop & Mobile 375px) */}
      {previewMode !== "off" ? (
        <section className="rounded border p-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border)" }}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">Pratinjau Draft Langsung (/?preview=draft)</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPreviewMode("split")}
                className={previewMode === "split" ? "pb-btn-primary text-xs" : "pb-btn-secondary text-xs"}
              >
                Split View (Desktop + 375px)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("mobile")}
                className={previewMode === "mobile" ? "pb-btn-primary text-xs" : "pb-btn-secondary text-xs"}
              >
                Ponsel (375px)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("desktop")}
                className={previewMode === "desktop" ? "pb-btn-primary text-xs" : "pb-btn-secondary text-xs"}
              >
                Desktop
              </button>
            </div>
          </div>
          {previewMode === "split" ? (
            <div className="grid gap-4 rounded border bg-black/10 p-3 xl:grid-cols-12" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <div className="xl:col-span-8">
                <p className="mb-1.5 text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                  Tampilan Desktop Lebar
                </p>
                <iframe
                  key={`desk-${previewKey}`}
                  src="/?preview=draft"
                  title="Live Preview Draft Desktop"
                  width={1080}
                  height={620}
                  className="w-full rounded border bg-white"
                  style={{ height: "620px", borderColor: "var(--pb-border)" }}
                />
              </div>
              <div className="flex flex-col items-center xl:col-span-4">
                <p className="mb-1.5 text-xs font-semibold" style={{ color: "var(--pb-muted)" }}>
                  Tampilan Ponsel (375px)
                </p>
                <iframe
                  key={`mob-${previewKey}`}
                  src="/?preview=draft"
                  title="Live Preview Draft Ponsel 375px"
                  width={375}
                  height={620}
                  className="rounded border bg-white"
                  style={{ width: "375px", height: "620px", borderColor: "var(--pb-border)" }}
                />
              </div>
            </div>
          ) : (
            <div className="flex justify-center overflow-x-auto rounded border bg-black/10 p-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
              <iframe
                key={previewKey}
                src="/?preview=draft"
                title="Live Preview Draft Halaman Depan"
                width={previewMode === "mobile" ? 375 : 1080}
                height={640}
                className="rounded border bg-white"
                style={{
                  width: previewMode === "mobile" ? "375px" : "100%",
                  height: "640px",
                  borderColor: "var(--pb-border)",
                }}
              />
            </div>
          )}
        </section>
      ) : null}

      {/* 0. Saklar 4 Fase Acara */}
      <section className="rounded border p-6 space-y-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold">Saklar 4 Fase Acara</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
              Ubah fase aktif situs publik. Gunakan tombol Buka Live Preview di atas untuk mengecek tampilan Desktop dan Ponsel 375px.
            </p>
          </div>
          <span className="rounded border px-3 py-1 text-xs font-bold" style={{ borderColor: "var(--pb-accent)", color: "var(--pb-accent)", backgroundColor: "var(--pb-bg)" }}>
            Fase Aktif: {eventPhase}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PHASE_OPTIONS.map((ph) => {
            const active = eventPhase === ph.key;
            return (
              <button
                key={ph.key}
                type="button"
                disabled={phaseBusy}
                onClick={() => void handlePhaseChange(ph.key)}
                className="rounded border-2 p-3.5 text-left transition-colors"
                style={{
                  backgroundColor: active ? "var(--pb-bg)" : "transparent",
                  borderColor: active ? "var(--pb-cta-bg)" : "var(--pb-border-subtle)",
                }}
              >
                <p className="text-sm font-bold" style={{ color: active ? "var(--pb-cta-bg)" : "var(--pb-text)" }}>
                  {ph.label}
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  {ph.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. Theme Manager Nusantara + Real-Time WCAG Validator */}
      <section className="rounded border p-6 space-y-5" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <div>
          <h2 className="font-display text-2xl font-bold">1. Theme Manager Nusantara (Terkunci WCAG AA)</h2>
          <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
            Mengatur tema bingkai, border samping desktop, divider header, dan warna UI website saja. Tidak mengubah tema cerita, judul naskah, atau gambar poster 5 kelas.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cms-theme-mode" className="mb-1.5 block text-xs font-semibold">Mode Kanvas Utama</label>
            <select
              id="cms-theme-mode"
              value={themeMode}
              onChange={(e) => setThemeMode(e.target.value as ThemeMode)}
              className="pb-input text-sm"
            >
              <option value="USER_TOGGLE">Pilihan Pengunjung (Toggle Terang/Gelap)</option>
              <option value="LIGHT">Tetap Terang (Krem Lontar)</option>
              <option value="DARK">Tetap Gelap (Kayu Panggung)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cms-palette" className="mb-1.5 block text-xs font-semibold">Preset Palet Nusantara</label>
            <select
              id="cms-palette"
              value={themeTokens.palette_preset}
              onChange={(e) =>
                setThemeTokens((t) => ({
                  ...t,
                  palette_preset: e.target.value as PalettePresetKey,
                  custom_light_bg: "",
                  custom_light_text: "",
                  custom_light_accent: "",
                  custom_light_cta_bg: "",
                  custom_light_cta_text: "",
                  custom_dark_bg: "",
                  custom_dark_text: "",
                  custom_dark_accent: "",
                  custom_dark_cta_bg: "",
                  custom_dark_cta_text: "",
                }))
              }
              className="pb-input text-sm"
            >
              {Object.values(PALETTE_PRESETS).map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cms-motif" className="mb-1.5 block text-xs font-semibold">Motif &amp; Ornamen Pembatas</label>
            <select
              id="cms-motif"
              value={themeTokens.motif}
              onChange={(e) => setThemeTokens((t) => ({ ...t, motif: e.target.value as MotifPattern }))}
              className="pb-input text-sm"
            >
              <option value="parang">Batik Parang</option>
              <option value="songket">Songket</option>
              <option value="megamendung">Mega Mendung</option>
              <option value="tenun_ikat">Tenun Ikat</option>
              <option value="none">Tanpa Motif (Garis Halus)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cms-font" className="mb-1.5 block text-xs font-semibold">Pasangan Tipografi Kurasi</label>
            <select
              id="cms-font"
              value={themeTokens.font_pair}
              onChange={(e) => setThemeTokens((t) => ({ ...t, font_pair: e.target.value as FontPairKey }))}
              className="pb-input text-sm"
            >
              <option value="playfair_jakarta">Playfair Display + Plus Jakarta Sans</option>
              <option value="cormorant_jakarta">Cormorant Garamond + Plus Jakarta Sans</option>
              <option value="fraunces_jakarta">Fraunces + Plus Jakarta Sans</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="cms-motif-intensity" className="mb-1.5 block text-xs font-semibold">Intensitas Ornamen</label>
            <select
              id="cms-motif-intensity"
              value={themeTokens.motif_intensity}
              onChange={(e) =>
                setThemeTokens((t) => ({ ...t, motif_intensity: e.target.value as MotifIntensity }))
              }
              className="pb-input text-sm"
            >
              <option value="subtle">Tipis (Tenang)</option>
              <option value="medium">Sedang (Tegas)</option>
            </select>
          </div>
          <div>
            <label htmlFor="cms-custom-cta" className="mb-1.5 block text-xs font-semibold">
              Override Warna Tombol CTA Terang (Opsional Hex)
            </label>
            <input
              id="cms-custom-cta"
              type="text"
              placeholder="#9E2A2B…"
              value={themeTokens.custom_light_cta_bg ?? ""}
              onChange={(e) => setThemeTokens((t) => ({ ...t, custom_light_cta_bg: e.target.value }))}
              className="pb-input font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="cms-custom-accent" className="mb-1.5 block text-xs font-semibold">
              Override Warna Aksen Terang (Opsional Hex)
            </label>
            <input
              id="cms-custom-accent"
              type="text"
              placeholder="#7A5608…"
              value={themeTokens.custom_light_accent ?? ""}
              onChange={(e) => setThemeTokens((t) => ({ ...t, custom_light_accent: e.target.value }))}
              className="pb-input font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="cms-custom-dark-cta" className="mb-1.5 block text-xs font-semibold">
              Override Tombol CTA Gelap (Opsional Hex)
            </label>
            <input
              id="cms-custom-dark-cta"
              type="text"
              placeholder="#E0A938…"
              value={themeTokens.custom_dark_cta_bg ?? ""}
              onChange={(e) => setThemeTokens((t) => ({ ...t, custom_dark_cta_bg: e.target.value }))}
              className="pb-input font-mono text-sm"
            />
          </div>
        </div>

        {/* Live WCAG AA Contrast Validator Readout */}
        <div
          className="rounded border p-4"
          style={{
            backgroundColor: liveContrast.valid ? "var(--pb-success-bg)" : "var(--pb-danger-bg)",
            borderColor: liveContrast.valid ? "var(--pb-success)" : "var(--pb-danger)",
          }}
        >
          <p
            className="text-xs font-bold"
            style={{ color: liveContrast.valid ? "var(--pb-success)" : "var(--pb-danger)" }}
          >
            {liveContrast.valid
              ? "Validator Kontras WCAG AA: LULUS (Semua 8 pasangan teks >= 4.5:1)"
              : "Validator Kontras WCAG AA: GAGAL (Publikasi diblokir hingga kontras >= 4.5:1)"}
          </p>
          <div className="mt-2 grid gap-1.5 text-xs sm:grid-cols-2">
            {liveContrast.checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between gap-2">
                <span style={{ color: "var(--pb-text)" }}>{c.label}</span>
                <span
                  className="font-mono font-bold tabular-nums"
                  style={{ color: c.pass ? "var(--pb-success)" : "var(--pb-danger)" }}
                >
                  {c.ratio}:1 ({c.pass ? "PASS" : "FAIL"})
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Identitas & Metadata Acara ([REAL DATA]) */}
      <section className="rounded border p-6 space-y-4" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">2. Identitas, Tanggal, Lokasi &amp; Aset Acara</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="meta-event-name" className="mb-1 block text-xs font-semibold">Nama Acara</label>
            <input
              id="meta-event-name"
              value={eventMeta.event_name}
              onChange={(e) => setEventMeta({ ...eventMeta, event_name: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-school" className="mb-1 block text-xs font-semibold">Nama Sekolah / Penyelenggara</label>
            <input
              id="meta-school"
              value={eventMeta.school_name}
              onChange={(e) => setEventMeta({ ...eventMeta, school_name: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-date-label" className="mb-1 block text-xs font-semibold">Teks Tanggal Acara</label>
            <input
              id="meta-date-label"
              value={eventMeta.event_date_label}
              onChange={(e) => setEventMeta({ ...eventMeta, event_date_label: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-open-gate" className="mb-1 block text-xs font-semibold">Jam Open Gate</label>
            <input
              id="meta-open-gate"
              value={eventMeta.open_gate_label}
              onChange={(e) => setEventMeta({ ...eventMeta, open_gate_label: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-venue" className="mb-1 block text-xs font-semibold">Nama Gedung / Aula</label>
            <input
              id="meta-venue"
              value={eventMeta.venue_name}
              onChange={(e) => setEventMeta({ ...eventMeta, venue_name: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-maps" className="mb-1 block text-xs font-semibold">Tautan Google Maps</label>
            <input
              id="meta-maps"
              type="url"
              value={eventMeta.maps_url}
              onChange={(e) => setEventMeta({ ...eventMeta, maps_url: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="meta-address" className="mb-1 block text-xs font-semibold">Alamat Lengkap Gedung</label>
            <input
              id="meta-address"
              value={eventMeta.venue_address}
              onChange={(e) => setEventMeta({ ...eventMeta, venue_address: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-wa" className="mb-1 block text-xs font-semibold">WhatsApp Resmi Panitia (628...)</label>
            <input
              id="meta-wa"
              value={eventMeta.contact_wa}
              onChange={(e) => setEventMeta({ ...eventMeta, contact_wa: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-email" className="mb-1 block text-xs font-semibold">Email Resmi Panitia</label>
            <input
              id="meta-email"
              value={eventMeta.contact_email}
              onChange={(e) => setEventMeta({ ...eventMeta, contact_email: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-ig" className="mb-1 block text-xs font-semibold">Akun Instagram Resmi</label>
            <input
              id="meta-ig"
              value={eventMeta.contact_ig}
              onChange={(e) => setEventMeta({ ...eventMeta, contact_ig: e.target.value })}
              className="pb-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="meta-release-iso" className="mb-1 block text-xs font-semibold">
              Target Tanggal &amp; Jam Countdown Rilis Tiket (WIB)
            </label>
            <input
              id="meta-release-iso"
              type="datetime-local"
              value={isoToWibLocal(eventMeta.ticket_release_iso)}
              onChange={(e) =>
                setEventMeta({
                  ...eventMeta,
                  ticket_release_iso: wibLocalToIso(e.target.value),
                })
              }
              className="pb-input text-sm"
            />
            <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
              Jadwal aktif: <strong>{formatWibPreview(eventMeta.ticket_release_iso)}</strong>
            </p>
          </div>
        </div>

        {/* Media uploads */}
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
          <div>
            <label htmlFor="upload-logo" className="mb-1 block text-xs font-semibold">
              Unggah Logo &amp; Ikon Situs (PNG/JPG/WebP)
            </label>
            <input
              id="upload-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingField === "logo_url"}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadMetaImage("logo_url", f);
              }}
              className="pb-input text-xs"
            />
            {eventMeta.logo_url ? (
              <p className="mt-1 truncate text-xs" style={{ color: "var(--pb-muted)" }}>Aktif: {eventMeta.logo_url}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="upload-hero" className="mb-1 block text-xs font-semibold">
              Unggah Banner Hero (Desktop &amp; Mobile 16:9)
            </label>
            <input
              id="upload-hero"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingField === "hero_image_url"}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadMetaImage("hero_image_url", f);
              }}
              className="pb-input text-xs"
            />
            <p className="mt-1 truncate text-xs" style={{ color: "var(--pb-muted)" }}>Aktif: {eventMeta.hero_image_url}</p>
          </div>
          <div>
            <label htmlFor="upload-og" className="mb-1 block text-xs font-semibold">
              Unggah Gambar OpenGraph / Share WA (1200x630)
            </label>
            <input
              id="upload-og"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingField === "og_image_url"}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadMetaImage("og_image_url", f);
              }}
              className="pb-input text-xs"
            />
            {eventMeta.og_image_url ? (
              <p className="mt-1 truncate text-xs" style={{ color: "var(--pb-muted)" }}>Aktif: {eventMeta.og_image_url}</p>
            ) : null}
          </div>
        </div>
      </section>

      {/* 3. Section Manager (Reorder + Toggle + Content Editor) */}
      <section className="rounded border p-6" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
        <h2 className="font-display text-2xl font-bold">3. Section Manager Halaman Depan</h2>
        <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
          Atur urutan section (Naik/Turun), tampilkan atau sembunyikan section, lalu sunting isi teksnya.
        </p>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          {/* Left: Ordered List with WCAG 2.5.7 Single-Pointer Up/Down Buttons */}
          <div className="space-y-2 lg:col-span-5">
            {sections.map((sec, idx) => {
              const selected = activeSection?.sectionKey === sec.sectionKey;
              return (
                <div
                  key={sec.sectionKey}
                  className="flex items-center justify-between gap-2 rounded border p-3"
                  style={{
                    backgroundColor: selected ? "var(--pb-bg)" : "transparent",
                    borderColor: selected ? "var(--pb-accent)" : "var(--pb-border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSectionKey(sec.sectionKey)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold">
                      {idx + 1}. {SECTION_LABELS[sec.sectionKey] ?? sec.sectionKey}
                    </p>
                    <p className="text-xs" style={{ color: sec.isVisible ? "var(--pb-success)" : "var(--pb-muted)" }}>
                      {sec.isVisible ? "Tampil di halaman depan" : "Disembunyikan"}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Naikkan ${sec.sectionKey}`}
                      onClick={() => moveSection(idx, -1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded border text-xs font-bold"
                      style={{ borderColor: "var(--pb-border)" }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1}
                      aria-label={`Turunkan ${sec.sectionKey}`}
                      onClick={() => moveSection(idx, 1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded border text-xs font-bold"
                      style={{ borderColor: "var(--pb-border)" }}
                    >
                      ↓
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Structured Content Editor for Selected Section */}
          <div className="lg:col-span-7">
            {activeSection ? (
              <div className="space-y-4 rounded border p-5" style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                  <h3 className="font-display text-xl font-bold">
                    Sunting: {SECTION_LABELS[activeSection.sectionKey] ?? activeSection.sectionKey}
                  </h3>
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={activeSection.isVisible}
                      onChange={(e) =>
                        updateSection(activeSection.sectionKey, { isVisible: e.target.checked })
                      }
                      className="h-4 w-4"
                    />
                    <span>Tampilkan Section</span>
                  </label>
                </div>

                <div>
                  <label htmlFor="sec-heading" className="mb-1 block text-xs font-semibold">Judul Utama Section</label>
                  <input
                    id="sec-heading"
                    value={activeSection.contentDraft.heading ?? ""}
                    onChange={(e) =>
                      updateSectionDraft(activeSection.sectionKey, { heading: e.target.value })
                    }
                    className="pb-input text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="sec-subheading" className="mb-1 block text-xs font-semibold">Subjudul / Keterangan Singkat</label>
                  <textarea
                    id="sec-subheading"
                    rows={3}
                    value={activeSection.contentDraft.subheading ?? ""}
                    onChange={(e) =>
                      updateSectionDraft(activeSection.sectionKey, { subheading: e.target.value })
                    }
                    className="pb-input text-sm"
                  />
                </div>

                {activeSection.sectionKey === "hero" ? (
                  <div className="space-y-4">
                    <div
                      className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"
                      style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-surface)" }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wide sm:col-span-2" style={{ color: "var(--pb-accent)" }}>
                        Tombol Fase Penjualan (SALES)
                      </p>
                      <div>
                        <label htmlFor="sec-cta1-label" className="mb-1 block text-xs font-semibold">Label Tombol Utama</label>
                        <input
                          id="sec-cta1-label"
                          value={activeSection.contentDraft.primary_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { primary_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="sec-cta1-href" className="mb-1 block text-xs font-semibold">Tujuan Tombol Utama</label>
                        <select
                          id="sec-cta1-href"
                          value={activeSection.contentDraft.primary_cta_href ?? "/pesan"}
                          onChange={(e) =>
                            updateSectionDraft("hero", { primary_cta_href: e.target.value })
                          }
                          className="pb-input text-sm"
                        >
                          {VALID_INTERNAL_ROUTES.map((r) => (
                            <option key={r.href} value={r.href}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="sec-cta2-label" className="mb-1 block text-xs font-semibold">Label Tombol Sekunder</label>
                        <input
                          id="sec-cta2-label"
                          value={activeSection.contentDraft.secondary_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { secondary_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="sec-cta2-href" className="mb-1 block text-xs font-semibold">Tujuan Tombol Sekunder</label>
                        <select
                          id="sec-cta2-href"
                          value={activeSection.contentDraft.secondary_cta_href ?? "/#etalase-pementasan"}
                          onChange={(e) =>
                            updateSectionDraft("hero", { secondary_cta_href: e.target.value })
                          }
                          className="pb-input text-sm"
                        >
                          {VALID_INTERNAL_ROUTES.map((r) => (
                            <option key={r.href} value={r.href}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div
                      className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"
                      style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-surface)" }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wide sm:col-span-2" style={{ color: "var(--pb-accent)" }}>
                        Pengaturan Fase 1 (Teaser &amp; Countdown Rilis Tiket)
                      </p>
                      <div className="sm:col-span-2">
                        <label htmlFor="hero-teaser-dt" className="mb-1 block text-xs font-semibold">
                          Tanggal &amp; Jam Target Countdown (WIB)
                        </label>
                        <input
                          id="hero-teaser-dt"
                          type="datetime-local"
                          value={isoToWibLocal(eventMeta.ticket_release_iso)}
                          onChange={(e) =>
                            setEventMeta({
                              ...eventMeta,
                              ticket_release_iso: wibLocalToIso(e.target.value),
                            })
                          }
                          className="pb-input text-sm"
                        />
                        <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                          Tampil di countdown: <strong>{formatWibPreview(eventMeta.ticket_release_iso)}</strong>
                        </p>
                      </div>
                      <div>
                        <label htmlFor="hero-cd-label" className="mb-1 block text-xs font-semibold">
                          Label Judul di Atas Countdown
                        </label>
                        <input
                          id="hero-cd-label"
                          placeholder="Hitung Mundur Pembukaan Tiket"
                          value={activeSection.contentDraft.countdown_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { countdown_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="hero-cd-expired" className="mb-1 block text-xs font-semibold">
                          Teks Saat Waktu Countdown Habis
                        </label>
                        <input
                          id="hero-cd-expired"
                          placeholder="Jadwal rilis tiket segera dibuka oleh panitia."
                          value={activeSection.contentDraft.countdown_expired_text ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { countdown_expired_text: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="hero-teaser-cta1" className="mb-1 block text-xs font-semibold">
                          Tombol Utama Fase Teaser (Ke Form Pengingat)
                        </label>
                        <input
                          id="hero-teaser-cta1"
                          placeholder="Ingatkan Saya Saat Tiket Dibuka"
                          value={activeSection.contentDraft.teaser_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { teaser_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="hero-teaser-cta2" className="mb-1 block text-xs font-semibold">
                          Tombol Kedua Fase Teaser (Lihat Pementasan)
                        </label>
                        <input
                          id="hero-teaser-cta2"
                          placeholder="Lihat 5 Pementasan"
                          value={activeSection.contentDraft.teaser_secondary_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { teaser_secondary_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                    </div>

                    <div
                      className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"
                      style={{ borderColor: "var(--pb-border-subtle)", backgroundColor: "var(--pb-surface)" }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wide sm:col-span-2" style={{ color: "var(--pb-accent)" }}>
                        Label Khusus Fase Hari-H (SHOWDAY) &amp; Dokumentasi (ARCHIVE)
                      </p>
                      <div>
                        <label htmlFor="hero-showday-badge" className="mb-1 block text-xs font-semibold">
                          Teks Banner Status Hari-H
                        </label>
                        <input
                          id="hero-showday-badge"
                          placeholder="Acara Berlangsung Hari Ini: Loket Pengambilan Tiket Dibuka"
                          value={activeSection.contentDraft.showday_badge_text ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { showday_badge_text: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="hero-archive-cta" className="mb-1 block text-xs font-semibold">
                          Label Tombol Utama Fase Dokumentasi / Arsip
                        </label>
                        <input
                          id="hero-archive-cta"
                          placeholder="Lihat Dokumentasi & Arsip Festival"
                          value={activeSection.contentDraft.archive_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("hero", { archive_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeSection.sectionKey === "about" ? (
                  <div className="space-y-5">
                    {/* Bagian Atas (Band A): Kotak Skema Tiket, Tombol Utama & Sekunder, Gambar Latar Banner */}
                    <div
                      className="space-y-4 rounded-lg border p-4"
                      style={{
                        borderColor: "var(--pb-border-subtle)",
                        backgroundColor: "var(--pb-bg)",
                      }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--pb-accent)" }}>
                        Bagian Atas: Banner Cerita, Kotak Info Skema &amp; Tombol
                      </p>

                      <div>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="sec-about-scheme" className="text-xs font-semibold">
                            Teks Kotak Info Skema Tiket (Kotak Highlight)
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateSectionDraft("about", {
                                  scheme_note:
                                    "Skema aktif saat ini: 1 tiket kursi bebas berlaku untuk menyaksikan seluruh rangkaian 5 pementasan.",
                                })
                              }
                              className="text-xs font-semibold underline"
                              style={{ color: "var(--pb-accent)" }}
                            >
                              Isi Teks Bawaan
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSectionDraft("about", { scheme_note: "" })}
                              className="text-xs underline"
                              style={{ color: "var(--pb-muted)" }}
                            >
                              Otomatis dari Produk Tiket
                            </button>
                          </div>
                        </div>
                        <textarea
                          id="sec-about-scheme"
                          rows={2}
                          placeholder="Kosongkan agar otomatis mengikuti skema produk tiket aktif, atau tulis teks kustom Anda di sini…"
                          value={activeSection.contentDraft.scheme_note ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("about", { scheme_note: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                        <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                          Jika diisi, teks ini menggantikan tulisan otomatis <em>&ldquo;Skema aktif saat ini: 1 tiket kursi bebas…&rdquo;</em> pada kotak sorotan di banner cerita (Fase Penjualan &amp; Hari-H).
                        </p>
                      </div>

                      <div>
                        <label htmlFor="sec-about-teaser-note" className="mb-1 block text-xs font-semibold">
                          Teks Kotak Info Khusus Fase Teaser (Saat Tiket Belum Dibuka)
                        </label>
                        <textarea
                          id="sec-about-teaser-note"
                          rows={2}
                          placeholder="Penjualan tiket belum dibuka. Intip 5 pementasan kelas 11 terlebih dahulu dan daftar pengingat agar langsung mendapat kabar saat tiket dirilis."
                          value={activeSection.contentDraft.teaser_note ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("about", { teaser_note: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                        <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                          Di Fase 1 (Teaser), tombol beli tiket otomatis diganti menjadi &ldquo;Ingatkan Saya&rdquo; &amp; &ldquo;Lihat 5 Pementasan&rdquo;. Di Fase 4 (Arsip/Dokumentasi), section ini otomatis disembunyikan agar hanya dokumentasi yang tampil.
                        </p>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="sec-about-cta1-label" className="mb-1 block text-xs font-semibold">
                            Label Tombol Utama (Banner Cerita)
                          </label>
                          <input
                            id="sec-about-cta1-label"
                            placeholder="Contoh: Pesan Tiket Pena Basanta"
                            value={activeSection.contentDraft.primary_cta_label ?? ""}
                            onChange={(e) =>
                              updateSectionDraft("about", { primary_cta_label: e.target.value })
                            }
                            className="pb-input text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="sec-about-cta1-href" className="mb-1 block text-xs font-semibold">
                            Tujuan Tombol Utama
                          </label>
                          <select
                            id="sec-about-cta1-href"
                            value={activeSection.contentDraft.primary_cta_href ?? "/pesan"}
                            onChange={(e) =>
                              updateSectionDraft("about", { primary_cta_href: e.target.value })
                            }
                            className="pb-input text-sm"
                          >
                            {VALID_INTERNAL_ROUTES.map((r) => (
                              <option key={r.href} value={r.href}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="sec-about-cta2-label" className="mb-1 block text-xs font-semibold">
                            Label Tombol Kedua (Opsional)
                          </label>
                          <input
                            id="sec-about-cta2-label"
                            placeholder="Kosongkan jika hanya ingin 1 tombol…"
                            value={activeSection.contentDraft.secondary_cta_label ?? ""}
                            onChange={(e) =>
                              updateSectionDraft("about", { secondary_cta_label: e.target.value })
                            }
                            className="pb-input text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="sec-about-cta2-href" className="mb-1 block text-xs font-semibold">
                            Tujuan Tombol Kedua
                          </label>
                          <select
                            id="sec-about-cta2-href"
                            value={activeSection.contentDraft.secondary_cta_href ?? "/#etalase-pementasan"}
                            onChange={(e) =>
                              updateSectionDraft("about", { secondary_cta_href: e.target.value })
                            }
                            className="pb-input text-sm"
                          >
                            {VALID_INTERNAL_ROUTES.map((r) => (
                              <option key={r.href} value={r.href}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="sec-about-banner" className="text-xs font-semibold">
                            Gambar Latar Banner Cerita (Opsional)
                          </label>
                          {activeSection.contentDraft.banner_image_url ? (
                            <button
                              type="button"
                              onClick={() => updateSectionDraft("about", { banner_image_url: "" })}
                              className="text-xs font-semibold underline"
                              style={{ color: "var(--pb-danger)" }}
                            >
                              Reset ke Artwork Bawaan (Terang/Gelap)
                            </button>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <input
                            id="sec-about-banner"
                            placeholder="Kosong = otomatis pakai artwork Terang/Gelap bawaan"
                            value={activeSection.contentDraft.banner_image_url ?? ""}
                            onChange={(e) =>
                              updateSectionDraft("about", { banner_image_url: e.target.value })
                            }
                            className="pb-input flex-1 text-sm"
                          />
                          <label className="pb-btn-secondary cursor-pointer text-xs">
                            <span>
                              {uploadingField === "section_about_banner" ? "Mengunggah…" : "Unggah Foto"}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void uploadSectionBannerImage("about", file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Bagian Bawah (Band B): Judul Sub-Blok, Paragraf, & Kartu Sorotan */}
                    <div
                      className="space-y-4 rounded-lg border p-4"
                      style={{
                        borderColor: "var(--pb-border-subtle)",
                        backgroundColor: "var(--pb-bg)",
                      }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wide" style={{ color: "var(--pb-accent)" }}>
                        Bagian Bawah: Pengenalan Festival &amp; Kartu Sorotan
                      </p>

                      <div>
                        <label htmlFor="sec-about-heading2" className="mb-1 block text-xs font-semibold">
                          Judul Blok Pengenalan Bawah
                        </label>
                        <input
                          id="sec-about-heading2"
                          placeholder="Ruang apresiasi karya teater siswa kelas 11"
                          value={activeSection.contentDraft.secondary_heading ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("about", { secondary_heading: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>

                      <div>
                        <label htmlFor="sec-body" className="mb-1 block text-xs font-semibold">
                          Paragraf Penjelasan Festival
                        </label>
                        <textarea
                          id="sec-body"
                          rows={4}
                          value={activeSection.contentDraft.body ?? ""}
                          onChange={(e) => updateSectionDraft("about", { body: e.target.value })}
                          className="pb-input text-sm"
                        />
                      </div>

                      <div className="border-t pt-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold">Kartu Sorotan Pengenalan</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateSectionDraft("about", {
                                highlights: [
                                  ...(activeSection.contentDraft.highlights ?? []),
                                  { title: "Sorotan baru", description: "Penjelasan singkat keunggulan acara." },
                                ],
                              })
                            }
                            className="text-xs font-semibold underline"
                            style={{ color: "var(--pb-accent)" }}
                          >
                            + Tambah Sorotan
                          </button>
                        </div>
                        <div className="space-y-2">
                          {(activeSection.contentDraft.highlights ?? []).map((hl, idx) => (
                            <div key={idx} className="space-y-1.5 rounded border p-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                              <div className="flex gap-2">
                                <input
                                  aria-label={`Judul sorotan ${idx + 1}`}
                                  value={hl.title}
                                  onChange={(e) => {
                                    const next = [...(activeSection.contentDraft.highlights ?? [])];
                                    next[idx] = { ...next[idx], title: e.target.value };
                                    updateSectionDraft("about", { highlights: next });
                                  }}
                                  className="pb-input flex-1 text-xs font-semibold"
                                />
                                <button
                                  type="button"
                                  aria-label={`Hapus sorotan ${idx + 1}`}
                                  onClick={() => {
                                    const next = (activeSection.contentDraft.highlights ?? []).filter((_, i) => i !== idx);
                                    updateSectionDraft("about", { highlights: next });
                                  }}
                                  className="rounded border px-3 text-xs font-bold"
                                  style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                                >
                                  ×
                                </button>
                              </div>
                              <textarea
                                aria-label={`Isi sorotan ${idx + 1}`}
                                rows={2}
                                value={hl.description}
                                onChange={(e) => {
                                  const next = [...(activeSection.contentDraft.highlights ?? [])];
                                  next[idx] = { ...next[idx], description: e.target.value };
                                  updateSectionDraft("about", { highlights: next });
                                }}
                                className="pb-input text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeSection.sectionKey === "posters" ? (
                  <div>
                    <label htmlFor="sec-posters-cta" className="mb-1 block text-xs font-semibold">
                      Teks Tautan Cepat Pesan Tiket (Hanya Tampil di Fase Penjualan &amp; Hari-H)
                    </label>
                    <input
                      id="sec-posters-cta"
                      placeholder="Langsung ke halaman pesan tiket"
                      value={activeSection.contentDraft.primary_cta_label ?? ""}
                      onChange={(e) =>
                        updateSectionDraft("posters", { primary_cta_label: e.target.value })
                      }
                      className="pb-input text-sm"
                    />
                  </div>
                ) : null}

                {activeSection.sectionKey === "barometer" ? (
                  <div>
                    <label htmlFor="sec-baro-empty" className="mb-1 block text-xs font-semibold">
                      Keterangan Saat Belum Ada Tiket Lunas
                    </label>
                    <textarea
                      id="sec-baro-empty"
                      rows={2}
                      placeholder="Belum ada tiket lunas yang memilih dukungan kelas. Pilih kelas dukungan Anda di halaman Pesan Tiket."
                      value={activeSection.contentDraft.body ?? ""}
                      onChange={(e) =>
                        updateSectionDraft("barometer", { body: e.target.value })
                      }
                      className="pb-input text-sm"
                    />
                  </div>
                ) : null}

                {activeSection.sectionKey === "info" ? (
                  <div className="space-y-4">
                    <p className="rounded border p-2.5 text-xs" style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}>
                      Catatan: Section Informasi Hari-H, Loket &amp; Aturan Ruang otomatis disembunyikan saat website masuk ke <strong>Fase 4 (Dokumentasi &amp; Arsip)</strong>.
                    </p>
                    <div>
                      <label htmlFor="sec-loket-title" className="mb-1 block text-xs font-semibold">
                        Judul Kartu Pengambilan Tiket di Loket
                      </label>
                      <input
                        id="sec-loket-title"
                        placeholder="Pengambilan Tiket di Loket"
                        value={activeSection.contentDraft.loket_title ?? ""}
                        onChange={(e) => updateSectionDraft("info", { loket_title: e.target.value })}
                        className="pb-input text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="sec-loket-a" className="mb-1 block text-xs font-semibold">
                        Keterangan Pengambilan Tiket di Loket
                      </label>
                      <textarea
                        id="sec-loket-a"
                        rows={3}
                        value={activeSection.contentDraft.loket_a_note ?? ""}
                        onChange={(e) => updateSectionDraft("info", { loket_a_note: e.target.value })}
                        className="pb-input text-sm"
                      />
                    </div>
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="sec-rundown-title" className="text-xs font-semibold">
                          Judul &amp; Daftar Susunan Waktu / Rundown
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateSectionDraft("info", {
                              rundown: [
                                ...(activeSection.contentDraft.rundown ?? []),
                                { time: "00:00", activity: "Kegiatan baru" },
                              ],
                            })
                          }
                          className="text-xs font-semibold underline"
                          style={{ color: "var(--pb-accent)" }}
                        >
                          + Tambah Baris
                        </button>
                      </div>
                      <input
                        id="sec-rundown-title"
                        placeholder="Susunan Waktu Hari-H"
                        value={activeSection.contentDraft.rundown_title ?? ""}
                        onChange={(e) => updateSectionDraft("info", { rundown_title: e.target.value })}
                        className="pb-input mb-2 text-sm"
                      />
                      <div className="space-y-2">
                        {(activeSection.contentDraft.rundown ?? []).map((row, idx) => (
                          <div key={idx} className="flex gap-2">
                            <input
                              aria-label={`Jam rundown ${idx + 1}`}
                              value={row.time}
                              onChange={(e) => {
                                const next = [...(activeSection.contentDraft.rundown ?? [])];
                                next[idx] = { ...next[idx], time: e.target.value };
                                updateSectionDraft("info", { rundown: next });
                              }}
                              className="pb-input w-36 text-xs"
                            />
                            <input
                              aria-label={`Aktivitas rundown ${idx + 1}`}
                              value={row.activity}
                              onChange={(e) => {
                                const next = [...(activeSection.contentDraft.rundown ?? [])];
                                next[idx] = { ...next[idx], activity: e.target.value };
                                updateSectionDraft("info", { rundown: next });
                              }}
                              className="pb-input flex-1 text-xs"
                            />
                            <button
                              type="button"
                              aria-label={`Hapus rundown ${idx + 1}`}
                              onClick={() => {
                                const next = (activeSection.contentDraft.rundown ?? []).filter((_, i) => i !== idx);
                                updateSectionDraft("info", { rundown: next });
                              }}
                              className="rounded border px-3 text-xs font-bold"
                              style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="border-t pt-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="sec-rules-title" className="text-xs font-semibold">
                          Judul &amp; Daftar Aturan Ruang Teater
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateSectionDraft("info", {
                              rules: [
                                ...(activeSection.contentDraft.rules ?? []),
                                { title: "Aturan baru", detail: "Keterangan tata tertib ruang teater." },
                              ],
                            })
                          }
                          className="text-xs font-semibold underline"
                          style={{ color: "var(--pb-accent)" }}
                        >
                          + Tambah Aturan
                        </button>
                      </div>
                      <input
                        id="sec-rules-title"
                        placeholder="Aturan Ruang Teater"
                        value={activeSection.contentDraft.rules_title ?? ""}
                        onChange={(e) => updateSectionDraft("info", { rules_title: e.target.value })}
                        className="pb-input mb-2 text-sm"
                      />
                      <div className="space-y-2">
                        {(activeSection.contentDraft.rules ?? []).map((rule, idx) => (
                          <div key={idx} className="space-y-1.5 rounded border p-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                            <div className="flex gap-2">
                              <input
                                aria-label={`Judul aturan ${idx + 1}`}
                                value={rule.title}
                                onChange={(e) => {
                                  const next = [...(activeSection.contentDraft.rules ?? [])];
                                  next[idx] = { ...next[idx], title: e.target.value };
                                  updateSectionDraft("info", { rules: next });
                                }}
                                className="pb-input flex-1 text-xs font-semibold"
                              />
                              <button
                                type="button"
                                aria-label={`Hapus aturan ${idx + 1}`}
                                onClick={() => {
                                  const next = (activeSection.contentDraft.rules ?? []).filter((_, i) => i !== idx);
                                  updateSectionDraft("info", { rules: next });
                                }}
                                className="rounded border px-3 text-xs font-bold"
                                style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                              >
                                ×
                              </button>
                            </div>
                            <textarea
                              aria-label={`Detail aturan ${idx + 1}`}
                              rows={2}
                              value={rule.detail}
                              onChange={(e) => {
                                const next = [...(activeSection.contentDraft.rules ?? [])];
                                next[idx] = { ...next[idx], detail: e.target.value };
                                updateSectionDraft("info", { rules: next });
                              }}
                              className="pb-input text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeSection.sectionKey === "faq" ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Daftar Pertanyaan FAQ</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSectionDraft("faq", {
                            faqs: [
                              ...(activeSection.contentDraft.faqs ?? []),
                              { question: "Pertanyaan baru?", answer: "Jawaban praktis panitia." },
                            ],
                          })
                        }
                        className="text-xs font-semibold underline"
                        style={{ color: "var(--pb-accent)" }}
                      >
                        + Tambah FAQ
                      </button>
                    </div>
                    {(activeSection.contentDraft.faqs ?? []).map((item, idx) => (
                      <div key={idx} className="space-y-2 rounded border p-3" style={{ borderColor: "var(--pb-border-subtle)" }}>
                        <div className="flex gap-2">
                          <input
                            aria-label={`Pertanyaan FAQ ${idx + 1}`}
                            value={item.question}
                            onChange={(e) => {
                              const next = [...(activeSection.contentDraft.faqs ?? [])];
                              next[idx] = { ...next[idx], question: e.target.value };
                              updateSectionDraft("faq", { faqs: next });
                            }}
                            className="pb-input flex-1 text-xs font-semibold"
                          />
                          <button
                            type="button"
                            aria-label={`Hapus FAQ ${idx + 1}`}
                            onClick={() => {
                              const next = (activeSection.contentDraft.faqs ?? []).filter((_, i) => i !== idx);
                              updateSectionDraft("faq", { faqs: next });
                            }}
                            className="rounded border px-3 text-xs font-bold"
                            style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                          >
                            Hapus
                          </button>
                        </div>
                        <textarea
                          aria-label={`Jawaban FAQ ${idx + 1}`}
                          rows={2}
                          value={item.answer}
                          onChange={(e) => {
                            const next = [...(activeSection.contentDraft.faqs ?? [])];
                            next[idx] = { ...next[idx], answer: e.target.value };
                            updateSectionDraft("faq", { faqs: next });
                          }}
                          className="pb-input text-xs"
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {activeSection.sectionKey === "teaser_reminder" ? (
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="teaser-dt-sync" className="mb-1 block text-xs font-semibold">
                        Tanggal &amp; Jam Countdown Rilis Tiket (WIB, tersinkron dengan Hero)
                      </label>
                      <input
                        id="teaser-dt-sync"
                        type="datetime-local"
                        value={isoToWibLocal(eventMeta.ticket_release_iso)}
                        onChange={(e) =>
                          setEventMeta({
                            ...eventMeta,
                            ticket_release_iso: wibLocalToIso(e.target.value),
                          })
                        }
                        className="pb-input text-sm"
                      />
                      <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                        Target saat ini: <strong>{formatWibPreview(eventMeta.ticket_release_iso)}</strong>
                      </p>
                    </div>
                    <div>
                      <label htmlFor="sec-teaser-body" className="mb-1 block text-xs font-semibold">
                        Catatan Tambahan di Atas Form Pengingat (Opsional)
                      </label>
                      <textarea
                        id="sec-teaser-body"
                        rows={2}
                        placeholder="Contoh: Masukkan email atau nomor WhatsApp aktif agar tidak ketinggalan informasi gelombang pertama."
                        value={activeSection.contentDraft.body ?? ""}
                        onChange={(e) =>
                          updateSectionDraft("teaser_reminder", { body: e.target.value })
                        }
                        className="pb-input text-sm"
                      />
                    </div>
                  </div>
                ) : null}

                {activeSection.sectionKey === "archive" ? (
                  <div className="space-y-5">
                    <p className="rounded border p-2.5 text-xs" style={{ borderColor: "var(--pb-border-subtle)", color: "var(--pb-muted)" }}>
                      Saat <strong>Fase 4 (Dokumentasi &amp; Arsip)</strong> aktif, halaman depan hanya menampilkan Hero statistik akhir, blok Dokumentasi &amp; Arsip ini, 5 arsip pementasan kelas, dan Barometer akhir (tanpa bagian pembelian tiket, penukaran gelang, metode pembayaran, atau info loket Hari-H).
                    </p>

                    <div>
                      <label htmlFor="sec-archive-note" className="mb-1 block text-xs font-semibold">
                        Penjelasan Dokumentasi &amp; Pesan Penutup Festival
                      </label>
                      <textarea
                        id="sec-archive-note"
                        rows={4}
                        placeholder="Tuliskan ringkasan jalannya festival, ucapan terima kasih, dan keterangan dokumentasi…"
                        value={activeSection.contentDraft.archive_summary_note ?? ""}
                        onChange={(e) =>
                          updateSectionDraft("archive", { archive_summary_note: e.target.value })
                        }
                        className="pb-input text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="sec-archive-video" className="mb-1 block text-xs font-semibold">
                        Tautan Video Dokumentasi / Aftermovie Utama (YouTube / Instagram, Opsional)
                      </label>
                      <input
                        id="sec-archive-video"
                        type="url"
                        placeholder="https://www.youtube.com/watch?v=…"
                        value={activeSection.contentDraft.archive_video_url ?? ""}
                        onChange={(e) =>
                          updateSectionDraft("archive", { archive_video_url: e.target.value })
                        }
                        className="pb-input text-sm"
                      />
                    </div>

                    <div className="border-t pt-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold">Galeri Foto Dokumentasi Festival</span>
                        <label className="pb-btn-secondary cursor-pointer text-xs">
                          <span>
                            {uploadingField === "section_archive_photo"
                              ? "Mengunggah foto…"
                              : "+ Unggah Foto Dokumentasi"}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void uploadArchivePhoto(file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                      {(activeSection.contentDraft.archive_photos ?? []).length === 0 ? (
                        <p className="text-xs" style={{ color: "var(--pb-muted)" }}>
                          Belum ada foto dokumentasi umum. Klik tombol unggah di atas untuk menambah foto momen panggung (foto khusus per kelas juga bisa diunggah di Editor 5 Pementasan).
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {(activeSection.contentDraft.archive_photos ?? []).map((photo, idx) => (
                            <div
                              key={`${photo.url}-${idx}`}
                              className="flex flex-wrap items-center gap-2 rounded border p-2.5"
                              style={{ borderColor: "var(--pb-border-subtle)" }}
                            >
                              <img
                                src={photo.url}
                                alt={photo.caption || `Foto ${idx + 1}`}
                                width={64}
                                height={44}
                                className="h-11 w-16 shrink-0 rounded object-cover"
                              />
                              <input
                                aria-label={`Keterangan foto dokumentasi ${idx + 1}`}
                                placeholder="Keterangan foto (caption)…"
                                value={photo.caption}
                                onChange={(e) => {
                                  const next = [...(activeSection.contentDraft.archive_photos ?? [])];
                                  next[idx] = { ...next[idx], caption: e.target.value };
                                  updateSectionDraft("archive", { archive_photos: next });
                                }}
                                className="pb-input flex-1 text-xs"
                              />
                              <button
                                type="button"
                                aria-label={`Hapus foto dokumentasi ${idx + 1}`}
                                onClick={() => {
                                  const next = (activeSection.contentDraft.archive_photos ?? []).filter(
                                    (_, i) => i !== idx
                                  );
                                  updateSectionDraft("archive", { archive_photos: next });
                                }}
                                className="rounded border px-3 py-2 text-xs font-bold"
                                style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border-t pt-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold">Catatan &amp; Sorotan Dokumentasi (Opsional)</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSectionDraft("archive", {
                              highlights: [
                                ...(activeSection.contentDraft.highlights ?? []),
                                { title: "Sorotan Dokumentasi", description: "Ringkasan momen atau apresiasi panitia." },
                              ],
                            })
                          }
                          className="text-xs font-semibold underline"
                          style={{ color: "var(--pb-accent)" }}
                        >
                          + Tambah Catatan Arsip
                        </button>
                      </div>
                      <div className="space-y-2">
                        {(activeSection.contentDraft.highlights ?? []).map((hl, idx) => (
                          <div
                            key={idx}
                            className="space-y-1.5 rounded border p-3"
                            style={{ borderColor: "var(--pb-border-subtle)" }}
                          >
                            <div className="flex gap-2">
                              <input
                                aria-label={`Judul catatan arsip ${idx + 1}`}
                                value={hl.title}
                                onChange={(e) => {
                                  const next = [...(activeSection.contentDraft.highlights ?? [])];
                                  next[idx] = { ...next[idx], title: e.target.value };
                                  updateSectionDraft("archive", { highlights: next });
                                }}
                                className="pb-input flex-1 text-xs font-semibold"
                              />
                              <button
                                type="button"
                                aria-label={`Hapus catatan arsip ${idx + 1}`}
                                onClick={() => {
                                  const next = (activeSection.contentDraft.highlights ?? []).filter(
                                    (_, i) => i !== idx
                                  );
                                  updateSectionDraft("archive", { highlights: next });
                                }}
                                className="rounded border px-3 text-xs font-bold"
                                style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                              >
                                ×
                              </button>
                            </div>
                            <textarea
                              aria-label={`Isi catatan arsip ${idx + 1}`}
                              rows={2}
                              value={hl.description}
                              onChange={(e) => {
                                const next = [...(activeSection.contentDraft.highlights ?? [])];
                                next[idx] = { ...next[idx], description: e.target.value };
                                updateSectionDraft("archive", { highlights: next });
                              }}
                              className="pb-input text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-4 border-t pt-4 sm:grid-cols-2" style={{ borderColor: "var(--pb-border-subtle)" }}>
                      <div>
                        <label htmlFor="sec-archive-cta-label" className="mb-1 block text-xs font-semibold">
                          Label Tombol Tambahan Arsip (Opsional)
                        </label>
                        <input
                          id="sec-archive-cta-label"
                          placeholder="Cek Riwayat Tiket Anda"
                          value={activeSection.contentDraft.primary_cta_label ?? ""}
                          onChange={(e) =>
                            updateSectionDraft("archive", { primary_cta_label: e.target.value })
                          }
                          className="pb-input text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="sec-archive-cta-href" className="mb-1 block text-xs font-semibold">
                          Tujuan Tombol Tambahan Arsip
                        </label>
                        <select
                          id="sec-archive-cta-href"
                          value={activeSection.contentDraft.primary_cta_href ?? "/lacak"}
                          onChange={(e) =>
                            updateSectionDraft("archive", { primary_cta_href: e.target.value })
                          }
                          className="pb-input text-sm"
                        >
                          {VALID_INTERNAL_ROUTES.map((r) => (
                            <option key={r.href} value={r.href}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { REGION_THEMES, type ArchiveMedia, type CastCrewMember, type RegionThemeKey, type ShowPublishState } from "@/types/domain";
import { CLASS_FRAME_ACCENTS } from "@/lib/client/show-display";
import { AlertTriGlyph, CheckSealGlyph } from "@/components/icons/StageIcons";

interface ShowRecord {
  id: string;
  slug: string;
  className: string;
  title: string;
  tagline: string;
  synopsisShort: string;
  synopsisFull: string;
  posterUrl: string;
  trailerUrl: string;
  scheduleLabel: string;
  durationLabel: string;
  ageGuidance: string;
  castAndCrew: CastCrewMember[];
  regionThemeKey: RegionThemeKey;
  publishState: ShowPublishState;
  sortOrder: number;
  archiveMedia: ArchiveMedia;
}

export default function AdminShowsPage() {
  const [shows, setShows] = useState<ShowRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<ShowRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingArchivePhoto, setUploadingArchivePhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/shows", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal memuat daftar 5 pementasan.");
        return;
      }
      const list: ShowRecord[] = data.shows ?? [];
      setShows(list);
      if (list.length > 0) {
        const pick = list.find((s) => s.id === selectedId) ?? list[0];
        setSelectedId(pick.id);
        setDraft(pick);
      }
    } catch {
      setError("Koneksi terganggu saat memuat data pementasan.");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void load();
  }, [load]);

  function selectShow(show: ShowRecord) {
    setSelectedId(show.id);
    setDraft(show);
    setNotice(null);
    setError(null);
  }

  async function handlePosterUpload(file: File) {
    if (!draft) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", `poster-${draft.slug}`);
      const res = await fetch("/api/admin/media/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah poster.");
      } else {
        setDraft({ ...draft, posterUrl: data.publicUrl });
        setNotice("Poster baru diunggah. Tekan Simpan Pementasan agar tayang.");
      }
    } catch {
      setError("Koneksi terganggu saat mengunggah poster.");
    } finally {
      setUploading(false);
    }
  }

  async function handleArchivePhotoUpload(file: File) {
    if (!draft) return;
    setUploadingArchivePhoto(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("prefix", `archive-${draft.slug}`);
      const res = await fetch("/api/admin/media/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mengunggah foto dokumentasi.");
      } else {
        const currentPhotos = draft.archiveMedia?.photos ?? [];
        setDraft({
          ...draft,
          archiveMedia: {
            recording_url: draft.archiveMedia?.recording_url ?? "",
            photos: [...currentPhotos, { url: data.publicUrl, caption: `Dokumentasi ${draft.className}` }],
          },
        });
        setNotice("Foto dokumentasi ditambahkan ke daftar arsip. Tekan Simpan Perubahan Pementasan.");
      }
    } catch {
      setError("Koneksi terganggu saat mengunggah foto dokumentasi.");
    } finally {
      setUploadingArchivePhoto(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/shows", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal menyimpan perubahan pementasan.");
      } else {
        setNotice(`Perubahan untuk ${data.show.className} berhasil disimpan.`);
        await load();
      }
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !draft) {
    return <p className="text-sm" style={{ color: "var(--pb-muted)" }}>Memuat editor 5 pementasan kelas…</p>;
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="border-b pb-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
        <h1 className="font-display text-3xl font-bold">Editor 5 Pementasan Kelas</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--pb-muted)" }}>
          Atur judul naskah bebas sesuai karya tiap kelas (drama, komedi, misteri, thriller, atau genre lainnya), unggah poster bersih 2:3 tanpa overlay motif, tautan trailer YouTube/Instagram, sinopsis, pemeran &amp; kru, serta arsip Fase 4.
        </p>
      </div>

      {/* 5 Class Selector Tabs */}
      <div className="grid gap-2 sm:grid-cols-5">
        {shows.map((s) => {
          const active = draft?.id === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => selectShow(s)}
              className="rounded border p-3 text-left transition-colors"
              style={{
                backgroundColor: active ? "var(--pb-surface)" : "transparent",
                borderColor: active ? "var(--pb-cta-bg)" : "var(--pb-border-subtle)",
              }}
            >
              <p className="truncate text-xs font-bold" style={{ color: "var(--pb-accent)" }}>
                {s.className}
              </p>
              <p className="mt-0.5 truncate font-display text-sm font-bold">{s.title}</p>
            </button>
          );
        })}
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-danger-bg)", borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}>
          <AlertTriGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded border p-4 text-sm font-semibold" style={{ backgroundColor: "var(--pb-success-bg)", borderColor: "var(--pb-success)", color: "var(--pb-success)" }}>
          <CheckSealGlyph className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {draft ? (
        <form onSubmit={handleSave} className="space-y-6 rounded border p-6" style={{ backgroundColor: "var(--pb-surface)", borderColor: "var(--pb-border-subtle)" }}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="show-class" className="mb-1 block text-xs font-semibold">Nama Kelas</label>
              <input
                id="show-class"
                value={draft.className}
                onChange={(e) => setDraft({ ...draft, className: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
            <div>
              <label htmlFor="show-slug" className="mb-1 block text-xs font-semibold">Slug URL (/pementasan/...)</label>
              <input
                id="show-slug"
                value={draft.slug}
                onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase() })}
                className="pb-input font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="show-theme" className="mb-1 block text-xs font-semibold">Warna Aksen Bingkai UI Kelas (WCAG AA)</label>
              <select
                id="show-theme"
                value={draft.regionThemeKey}
                onChange={(e) => setDraft({ ...draft, regionThemeKey: e.target.value as RegionThemeKey })}
                className="pb-input text-sm"
              >
                {Object.values(REGION_THEMES).map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px]" style={{ color: "var(--pb-muted)" }}>
                Hanya mengatur warna aksen bingkai kartu dan header halaman; tidak mengubah tema cerita atau isi poster.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="show-title" className="mb-1 block text-xs font-semibold">Judul Pementasan Teater</label>
              <input
                id="show-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="pb-input text-sm font-semibold"
              />
            </div>
            <div>
              <label htmlFor="show-publish" className="mb-1 block text-xs font-semibold">Status Publikasi (Poster Reveal Fase 1)</label>
              <select
                id="show-publish"
                value={draft.publishState}
                onChange={(e) => setDraft({ ...draft, publishState: e.target.value as ShowPublishState })}
                className="pb-input text-sm"
              >
                <option value="PUBLISHED">Terbuka (Poster &amp; Detail Tayang)</option>
                <option value="TEASER_LOCKED">Terkunci Teaser (Khusus Fase 1)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="show-sched" className="mb-1 block text-xs font-semibold">Jadwal / Urutan Tampil</label>
              <input
                id="show-sched"
                value={draft.scheduleLabel}
                onChange={(e) => setDraft({ ...draft, scheduleLabel: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
            <div>
              <label htmlFor="show-dur" className="mb-1 block text-xs font-semibold">Estimasi Durasi</label>
              <input
                id="show-dur"
                value={draft.durationLabel}
                onChange={(e) => setDraft({ ...draft, durationLabel: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
            <div>
              <label htmlFor="show-age" className="mb-1 block text-xs font-semibold">Klasifikasi Penonton</label>
              <input
                id="show-age"
                value={draft.ageGuidance}
                onChange={(e) => setDraft({ ...draft, ageGuidance: e.target.value })}
                className="pb-input text-sm"
              />
            </div>
          </div>

          {/* Poster & Trailer + Clean 2:3 Frame Preview */}
          <div className="grid gap-5 sm:grid-cols-12">
            <div className="sm:col-span-3">
              <div
                className="overflow-hidden rounded border-2 p-2"
                style={{
                  backgroundColor: "var(--pb-bg)",
                  borderColor: (CLASS_FRAME_ACCENTS[draft.regionThemeKey] ?? CLASS_FRAME_ACCENTS.soga).accent,
                }}
              >
                <img
                  src={draft.posterUrl}
                  alt={`Pratinjau poster bersih ${draft.className}`}
                  width={300}
                  height={450}
                  className="aspect-[2/3] w-full rounded-sm object-cover"
                />
              </div>
              <p className="mt-1.5 text-[11px]" style={{ color: "var(--pb-muted)" }}>
                Pratinjau: warna aksen hanya di bingkai luar, area poster tetap 100% bersih.
              </p>
            </div>
            <div className="space-y-4 sm:col-span-9">
              <div>
                <label htmlFor="show-poster-file" className="mb-1 block text-xs font-semibold">
                  Unggah Poster Bersih (Rasio 2:3, PNG/JPG/WebP, tanpa overlay batik)
                </label>
                <input
                  id="show-poster-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePosterUpload(f);
                  }}
                  className="pb-input text-xs"
                />
                <p className="mt-1 text-xs" style={{ color: "var(--pb-muted)" }}>
                  URL Poster aktif: {draft.posterUrl}
                </p>
              </div>
              <div>
                <label htmlFor="show-trailer" className="mb-1 block text-xs font-semibold">
                  Tautan Trailer (Hanya YouTube atau Instagram)
                </label>
                <input
                  id="show-trailer"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=… atau https://www.instagram.com/reel/…"
                  value={draft.trailerUrl}
                  onChange={(e) => setDraft({ ...draft, trailerUrl: e.target.value })}
                  className="pb-input text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="show-tagline" className="mb-1 block text-xs font-semibold">Tagline Singkat</label>
            <input
              id="show-tagline"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              className="pb-input text-sm"
            />
          </div>

          <div>
            <label htmlFor="show-syn-short" className="mb-1 block text-xs font-semibold">Sinopsis Singkat (untuk Kartu Poster &amp; Modal Preview Cepat)</label>
            <textarea
              id="show-syn-short"
              rows={2}
              value={draft.synopsisShort}
              onChange={(e) => setDraft({ ...draft, synopsisShort: e.target.value })}
              className="pb-input text-sm"
            />
          </div>

          <div>
            <label htmlFor="show-syn-full" className="mb-1 block text-xs font-semibold">Sinopsis Lengkap (untuk Halaman Detail Pementasan)</label>
            <textarea
              id="show-syn-full"
              rows={5}
              value={draft.synopsisFull}
              onChange={(e) => setDraft({ ...draft, synopsisFull: e.target.value })}
              className="pb-input text-sm"
            />
          </div>

          {/* Cast & Crew */}
          <div className="border-t pt-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold">Daftar Pemeran &amp; Kru (Digital Playbill)</span>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    castAndCrew: [...draft.castAndCrew, { role: "Pemeran", name: "" }],
                  })
                }
                className="text-xs font-semibold underline"
                style={{ color: "var(--pb-accent)" }}
              >
                + Tambah Anggota
              </button>
            </div>
            <div className="space-y-2">
              {draft.castAndCrew.map((c, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    aria-label={`Peran anggota ${idx + 1}`}
                    placeholder="Peran (misal Sutradara)…"
                    value={c.role}
                    onChange={(e) => {
                      const next = [...draft.castAndCrew];
                      next[idx] = { ...next[idx], role: e.target.value };
                      setDraft({ ...draft, castAndCrew: next });
                    }}
                    className="pb-input w-48 text-xs"
                  />
                  <input
                    aria-label={`Nama anggota ${idx + 1}`}
                    placeholder="Nama lengkap…"
                    value={c.name}
                    onChange={(e) => {
                      const next = [...draft.castAndCrew];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setDraft({ ...draft, castAndCrew: next });
                    }}
                    className="pb-input flex-1 text-xs"
                  />
                  <button
                    type="button"
                    aria-label={`Hapus anggota ${idx + 1}`}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        castAndCrew: draft.castAndCrew.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded border px-3 text-xs font-bold"
                    style={{ borderColor: "var(--pb-danger)", color: "var(--pb-danger)" }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Phase 4 Archive Media (Recording + Photo Gallery) */}
          <div className="border-t pt-4 space-y-4" style={{ borderColor: "var(--pb-border-subtle)" }}>
            <span className="block text-sm font-bold">Arsip Fase 4 (Galeri Foto Dokumentasi &amp; Rekaman Video)</span>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="show-recording" className="mb-1 block text-xs font-semibold">
                  Tautan Rekaman Penuh Pementasan (YouTube/Instagram)
                </label>
                <input
                  id="show-recording"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=…"
                  value={draft.archiveMedia?.recording_url ?? ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      archiveMedia: {
                        photos: draft.archiveMedia?.photos ?? [],
                        recording_url: e.target.value,
                      },
                    })
                  }
                  className="pb-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="show-archive-photo" className="mb-1 block text-xs font-semibold">
                  Tambah Foto Dokumentasi Arsip (PNG/JPG/WebP, maks 20 foto)
                </label>
                <input
                  id="show-archive-photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingArchivePhoto}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleArchivePhotoUpload(f);
                  }}
                  className="pb-input text-xs"
                />
              </div>
            </div>

            {(draft.archiveMedia?.photos ?? []).length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {(draft.archiveMedia?.photos ?? []).map((photo, idx) => (
                  <div
                    key={photo.url + idx}
                    className="flex items-start gap-3 rounded border p-3"
                    style={{ backgroundColor: "var(--pb-bg)", borderColor: "var(--pb-border-subtle)" }}
                  >
                    <img
                      src={photo.url}
                      alt={photo.caption || `Foto arsip ${idx + 1}`}
                      width={96}
                      height={64}
                      className="h-16 w-24 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <input
                        aria-label={`Keterangan foto arsip ${idx + 1}`}
                        placeholder="Keterangan foto…"
                        value={photo.caption}
                        onChange={(e) => {
                          const nextPhotos = [...(draft.archiveMedia?.photos ?? [])];
                          nextPhotos[idx] = { ...nextPhotos[idx], caption: e.target.value };
                          setDraft({
                            ...draft,
                            archiveMedia: {
                              recording_url: draft.archiveMedia?.recording_url ?? "",
                              photos: nextPhotos,
                            },
                          });
                        }}
                        className="pb-input text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextPhotos = (draft.archiveMedia?.photos ?? []).filter((_, i) => i !== idx);
                          setDraft({
                            ...draft,
                            archiveMedia: {
                              recording_url: draft.archiveMedia?.recording_url ?? "",
                              photos: nextPhotos,
                            },
                          });
                        }}
                        className="text-xs font-semibold underline"
                        style={{ color: "var(--pb-danger)" }}
                      >
                        Hapus foto
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <button type="submit" disabled={saving} className="pb-btn-primary text-sm">
            {saving ? "Menyimpan perubahan…" : "Simpan Perubahan Pementasan"}
          </button>
        </form>
      ) : null}
    </div>
  );
}

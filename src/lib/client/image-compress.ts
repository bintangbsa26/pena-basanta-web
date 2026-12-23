/**
 * Compresses an uploaded receipt image inside the browser using HTML5 Canvas
 * to stay under 500 KB before sending to private server storage.
 */
export async function compressImageInBrowser(file: File, maxBytes = 480_000): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Pilih file gambar berformat JPG, PNG, atau WebP.");
  }

  // Already compact and supported
  if (file.size <= maxBytes && (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp")) {
    return file;
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar. Coba file lain."));
      el.src = bitmapUrl;
    });

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung kompresi gambar.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.85;
    let blob: Blob | null = null;
    while (quality >= 0.45) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
      );
      if (blob && blob.size <= maxBytes) break;
      quality -= 0.1;
    }

    if (!blob) {
      throw new Error("Gagal mengompresi bukti transfer.");
    }

    return new File([blob], `bukti-transfer-${Date.now()}.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

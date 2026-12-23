import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { sha256Hex } from "./crypto";

const MAX_PROOF_BYTES = 1_048_576; // 1 MB server cap (client compresses < 500 KB)
const MAX_PUBLIC_ASSET_BYTES = 3_145_728; // 3 MB for posters/banners

function getPrivateRoot(): string {
  return path.resolve(process.cwd(), "private_uploads", "proofs");
}

function getPublicUploadsRoot(): string {
  return path.resolve(process.cwd(), "public", "uploads");
}

export interface DetectedImageType {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  extension: "png" | "jpg" | "webp";
}

/**
 * Inspects file magic bytes instead of trusting user-supplied MIME or extension.
 */
export function detectImageMagicBytes(buf: Buffer): DetectedImageType | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

export async function savePrivatePaymentProof(buf: Buffer): Promise<{
  relativePath: string;
  mimeType: string;
  fileSizeBytes: number;
  fileSha256: string;
}> {
  if (buf.length === 0 || buf.length > MAX_PROOF_BYTES) {
    throw new Error("Ukuran file bukti transfer maksimal 1 MB.");
  }

  const detected = detectImageMagicBytes(buf);
  if (!detected) {
    throw new Error("Format file tidak valid. Gunakan gambar PNG, JPG, atau WebP asli.");
  }

  const dir = getPrivateRoot();
  await fs.mkdir(dir, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${detected.extension}`;
  const fullPath = path.resolve(dir, fileName);
  if (!fullPath.startsWith(dir)) {
    throw new Error("Path penyimpanan tidak valid.");
  }

  await fs.writeFile(fullPath, buf);

  return {
    relativePath: fileName,
    mimeType: detected.mimeType,
    fileSizeBytes: buf.length,
    fileSha256: sha256Hex(buf),
  };
}

export async function readPrivatePaymentProof(relativePath: string): Promise<Buffer> {
  const dir = getPrivateRoot();
  const safeName = path.basename(relativePath);
  const fullPath = path.resolve(dir, safeName);
  if (!fullPath.startsWith(dir)) {
    throw new Error("Akses file ditolak.");
  }
  return fs.readFile(fullPath);
}

export async function deletePrivatePaymentProof(relativePath: string): Promise<void> {
  const dir = getPrivateRoot();
  const safeName = path.basename(relativePath);
  const fullPath = path.resolve(dir, safeName);
  if (!fullPath.startsWith(dir)) return;
  try {
    await fs.unlink(fullPath);
  } catch {
    // Already removed
  }
}

export async function savePublicMediaAsset(
  buf: Buffer,
  prefix = "media"
): Promise<{ publicUrl: string; mimeType: string; fileSizeBytes: number }> {
  if (buf.length === 0 || buf.length > MAX_PUBLIC_ASSET_BYTES) {
    throw new Error("Ukuran gambar maksimal 3 MB.");
  }
  const detected = detectImageMagicBytes(buf);
  if (!detected) {
    throw new Error("Gunakan gambar PNG, JPG, atau WebP yang valid.");
  }
  const dir = getPublicUploadsRoot();
  await fs.mkdir(dir, { recursive: true });

  const safePrefix = prefix.replace(/[^a-z0-9_-]/gi, "").slice(0, 20) || "media";
  const fileName = `${safePrefix}-${crypto.randomUUID()}.${detected.extension}`;
  const fullPath = path.resolve(dir, fileName);
  if (!fullPath.startsWith(dir)) {
    throw new Error("Path unggahan tidak valid.");
  }
  await fs.writeFile(fullPath, buf);

  return {
    publicUrl: `/uploads/${fileName}`,
    mimeType: detected.mimeType,
    fileSizeBytes: buf.length,
  };
}

import QRCode from "qrcode";
import { PDFDocument } from "pdf-lib";
import { REGION_THEMES, type RegionThemeKey } from "@/types/domain";
import { formatIdr, formatOrderStatusLabel } from "@/lib/format";

export interface TicketDownloadData {
  eventName: string;
  schoolName: string;
  eventDateLabel: string;
  venueName: string;
  bookingCode: string;
  buyerName: string;
  productName: string;
  quantity: number;
  totalIdr: number;
  status: string;
  sessionNames: string[];
  supportedShowTitle?: string;
  supportedClassName?: string;
  supportedShowPosterUrl?: string;
  regionThemeKey?: RegionThemeKey;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function renderEticketCanvas(data: TicketDownloadData): Promise<HTMLCanvasElement> {
  const width = 900;
  const height = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung pada browser ini.");

  // Krem Lontar background
  ctx.fillStyle = "#FAF6EE";
  ctx.fillRect(0, 0, width, height);

  // Outer frame
  ctx.strokeStyle = "#7A5608";
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = "#9E2A2B";
  ctx.lineWidth = 2;
  ctx.strokeRect(38, 38, width - 76, height - 76);

  // Header band (Kayu Panggung) + 5-color Nusantara Batik top spectrum ribbon
  ctx.fillStyle = "#16110D";
  ctx.fillRect(40, 40, width - 80, 195);

  const batikBandColors = ["#7A4E1D", "#9B1C2E", "#1B4D7A", "#1B5E3F", "#5C2D7A"];
  const segW = (width - 80) / batikBandColors.length;
  batikBandColors.forEach((hex, idx) => {
    const sx = 40 + idx * segW;
    ctx.fillStyle = hex;
    ctx.fillRect(sx, 40, segW, 12);
    ctx.fillStyle = "#E0A938";
    ctx.beginPath();
    ctx.moveTo(sx + segW / 2, 42);
    ctx.lineTo(sx + segW / 2 + 7, 46);
    ctx.lineTo(sx + segW / 2, 50);
    ctx.lineTo(sx + segW / 2 - 7, 46);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = "#E0A938";
  ctx.font = "600 22px system-ui, sans-serif";
  ctx.fillText("E-TICKET RESMI FESTIVAL TEATER", 78, 98);

  ctx.fillStyle = "#FAF6EE";
  ctx.font = "700 48px Georgia, serif";
  ctx.fillText(data.eventName.slice(0, 28), 78, 158);

  ctx.fillStyle = "#D2C5B0";
  ctx.font = "500 20px system-ui, sans-serif";
  ctx.fillText(data.schoolName.slice(0, 56), 78, 200);

  // Status badge
  const isPaid = data.status === "PAID" || data.status === "REDEEMED";
  ctx.fillStyle = isPaid ? "#1B5E3F" : "#7A4E1D";
  ctx.fillRect(78, 270, width - 156, 56);
  ctx.fillStyle = "#FAF6EE";
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillText(formatOrderStatusLabel(data.status).toUpperCase(), 102, 306);

  // Booking code block
  ctx.fillStyle = "#544639";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText("KODE BOOKING", 78, 378);

  ctx.fillStyle = "#1F1812";
  ctx.font = "700 54px monospace";
  ctx.fillText(data.bookingCode, 78, 438);

  // QR shortcut on top right
  const qrDataUrl = await QRCode.toDataURL(data.bookingCode, {
    width: 220,
    margin: 1,
    color: { dark: "#16110D", light: "#FAF6EE" },
  });
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  ctx.strokeStyle = "#8A765E";
  ctx.lineWidth = 2;
  ctx.strokeRect(width - 298, 355, 220, 220);
  ctx.drawImage(qrImg, width - 298, 355, 220, 220);

  ctx.fillStyle = "#544639";
  ctx.font = "500 14px system-ui, sans-serif";
  ctx.fillText("Shortcut scan loket", width - 262, 598);

  // Buyer details
  const drawField = (label: string, value: string, y: number) => {
    ctx.fillStyle = "#7A5608";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText(label, 78, y);
    ctx.fillStyle = "#1F1812";
    ctx.font = "700 28px system-ui, sans-serif";
    ctx.fillText(value.slice(0, 36), 78, y + 36);
  };

  drawField("NAMA PEMESAN (TERKUNCI)", data.buyerName, 495);
  drawField("JUMLAH GELANG", `${data.quantity} GELANG`, 595);
  drawField("PRODUK TIKET", data.productName, 695);
  drawField("TOTAL PEMBAYARAN", formatIdr(data.totalIdr), 795);

  // Venue & Date
  ctx.strokeStyle = "#C4B39A";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(78, 875);
  ctx.lineTo(width - 78, 875);
  ctx.stroke();

  ctx.fillStyle = "#544639";
  ctx.font = "600 19px system-ui, sans-serif";
  ctx.fillText(`Jadwal: ${data.eventDateLabel.slice(0, 52)}`, 78, 922);
  ctx.fillText(`Lokasi: ${data.venueName.slice(0, 52)}`, 78, 958);
  ctx.fillText(`Sesi: ${data.sessionNames.join(", ").slice(0, 56)}`, 78, 994);

  // Mandatory wristband rule box
  ctx.fillStyle = "#F2EADB";
  ctx.fillRect(78, 1045, width - 156, 155);
  ctx.strokeStyle = "#9E2A2B";
  ctx.lineWidth = 2;
  ctx.strokeRect(78, 1045, width - 156, 155);

  ctx.fillStyle = "#9E2A2B";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("ATURAN PENUKARAN GELANG HARI-H", 104, 1088);

  ctx.fillStyle = "#1F1812";
  ctx.font = "500 18px system-ui, sans-serif";
  ctx.fillText("1. Tunjukkan Kode Booking + Nama Pemesan di loket pengambilan tiket.", 104, 1124);
  ctx.fillText("2. Seluruh gelang dalam 1 kode booking WAJIB ditukar sekaligus.", 104, 1156);
  ctx.fillText("3. Jangan bagikan Kode Booking atau QR ini ke media sosial.", 104, 1184);

  return canvas;
}

export async function downloadEticketPng(data: TicketDownloadData): Promise<void> {
  const canvas = await renderEticketCanvas(data);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat PNG."))), "image/png")
  );
  triggerBrowserDownload(blob, `E-Ticket-${data.bookingCode}.png`);
}

export async function downloadEticketPdf(data: TicketDownloadData): Promise<void> {
  const canvas = await renderEticketCanvas(data);
  const pngDataUrl = canvas.toDataURL("image/png");
  const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([450, 640]);
  const pngImage = await pdfDoc.embedPng(pngBytes);
  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width: 450,
    height: 640,
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  triggerBrowserDownload(blob, `E-Ticket-${data.bookingCode}.pdf`);
}

/**
 * Renders a 1080x1920 (9:16) Instagram Story card ("Aku Hadir") entirely in browser.
 * - Nusantara ornaments strictly on the outer border frame (website theme only).
 * - Places the class's clean 2:3 poster artwork unobstructed in the center.
 * - SECURITY: Strictly omits Booking Code and QR so sharing publicly never leaks ticket credentials!
 */
export async function downloadAkuHadirStoryPng(data: TicketDownloadData): Promise<void> {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung pada browser ini.");

  const theme = REGION_THEMES[data.regionThemeKey ?? "songket"] ?? REGION_THEMES.songket;

  // Deep Kayu Panggung backdrop
  ctx.fillStyle = "#16110D";
  ctx.fillRect(0, 0, width, height);

  // Colorful 5-hue Nusantara Batik woven crown & base ribbons (strictly outer shell frame)
  const storySpectrum = ["#E3A857", "#F27986", "#6BB0ED", "#5CC492", "#C294E8"];
  const ribbonW = (width - 96) / storySpectrum.length;
  storySpectrum.forEach((hex, i) => {
    const rx = 48 + i * ribbonW;
    ctx.fillStyle = hex;
    ctx.fillRect(rx, 48, ribbonW, 14);
    ctx.fillRect(rx, height - 62, ribbonW, 14);
  });

  // Outer editorial Nusantara double frame (theme strictly on frame)
  ctx.strokeStyle = "#E0A938";
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.strokeStyle = theme.darkAccent;
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 68, width - 136, height - 136);

  // Draw ornate Nusantara corner filigrees on the 4 outer corners only
  const drawCorner = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = "#E0A938";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 88);
    ctx.lineTo(0, 0);
    ctx.lineTo(88, 0);
    ctx.stroke();
    ctx.fillStyle = theme.darkAccent;
    ctx.beginPath();
    ctx.arc(34, 34, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.darkAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.quadraticCurveTo(46, 10, 62, 34);
    ctx.moveTo(14, 14);
    ctx.quadraticCurveTo(10, 46, 34, 62);
    ctx.stroke();
    ctx.restore();
  };
  drawCorner(76, 76, 1, 1);
  drawCorner(width - 76, 76, -1, 1);
  drawCorner(76, height - 76, 1, -1);
  drawCorner(width - 76, height - 76, -1, -1);

  // Top Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#E0A938";
  ctx.font = "600 30px system-ui, sans-serif";
  ctx.fillText("AKU HADIR DI PANGGUNG", width / 2, 195);

  ctx.fillStyle = "#FAF6EE";
  ctx.font = "700 80px Georgia, serif";
  ctx.fillText(data.eventName.slice(0, 20), width / 2, 295);

  ctx.fillStyle = "#D2C5B0";
  ctx.font = "500 28px system-ui, sans-serif";
  ctx.fillText("Festival 5 Pementasan Teater Kelas 11", width / 2, 355);

  // Clean 2:3 Poster Frame in Center (ZERO batik pattern/watermark over poster artwork)
  const posterW = 520;
  const posterH = 780;
  const posterX = (width - posterW) / 2;
  const posterY = 420;

  // Clean parchment mat behind poster
  ctx.fillStyle = "#FAF6EE";
  ctx.fillRect(posterX - 16, posterY - 16, posterW + 32, posterH + 32);
  ctx.strokeStyle = theme.darkAccent;
  ctx.lineWidth = 4;
  ctx.strokeRect(posterX - 16, posterY - 16, posterW + 32, posterH + 32);

  let posterDrawn = false;
  if (data.supportedShowPosterUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = data.supportedShowPosterUrl!;
      });
      ctx.drawImage(img, posterX, posterY, posterW, posterH);
      posterDrawn = true;
    } catch {
      posterDrawn = false;
    }
  }

  if (!posterDrawn) {
    ctx.fillStyle = "#221B15";
    ctx.fillRect(posterX, posterY, posterW, posterH);
    ctx.strokeStyle = "rgba(250, 246, 238, 0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(posterX + 24, posterY + 24, posterW - 48, posterH - 48);
    ctx.fillStyle = "#FAF6EE";
    ctx.font = "700 44px Georgia, serif";
    ctx.fillText("Sampai jumpa", width / 2, posterY + posterH / 2 - 16);
    ctx.fillText("di ruang teater!", width / 2, posterY + posterH / 2 + 44);
  }

  // Supported class & title underneath poster
  if (data.supportedClassName) {
    ctx.fillStyle = theme.darkAccent;
    ctx.font = "700 28px system-ui, sans-serif";
    ctx.fillText("MENDUKUNG PEMENTASAN", width / 2, 1300);

    ctx.fillStyle = "#FAF6EE";
    ctx.font = "700 46px Georgia, serif";
    ctx.fillText(data.supportedClassName.slice(0, 32), width / 2, 1368);

    if (data.supportedShowTitle) {
      ctx.fillStyle = "#D2C5B0";
      ctx.font = "500 32px system-ui, sans-serif";
      ctx.fillText(data.supportedShowTitle.slice(0, 38), width / 2, 1426);
    }
  } else {
    ctx.fillStyle = "#FAF6EE";
    ctx.font = "700 44px Georgia, serif";
    ctx.fillText("5 Kelas · 5 Lakon Teater", width / 2, 1355);
  }

  // Event schedule & venue footer (NO Booking Code, NO QR!)
  ctx.fillStyle = "#D2C5B0";
  ctx.font = "500 28px system-ui, sans-serif";
  ctx.fillText(data.eventDateLabel.slice(0, 44), width / 2, 1580);
  ctx.fillText(data.venueName.slice(0, 44), width / 2, 1630);

  ctx.fillStyle = "#E0A938";
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.fillText("Kartu berbagi resmi (tanpa kode booking & QR)", width / 2, 1748);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Gagal membuat kartu IG Story."))), "image/png")
  );
  triggerBrowserDownload(blob, `Aku-Hadir-${data.eventName.replace(/\s+/g, "-")}-9x16.png`);
}

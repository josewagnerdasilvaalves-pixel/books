import type { ReadingMode } from "../types/reader";

function formatDisplayTitle(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function wrapTitleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Sem Título"];
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, 14));
        current = "";
      }
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length > 3 ? `${last.slice(0, last.length - 1)}…` : `${last}…`;
  }

  return lines;
}

/**
 * Generates a stylized procedural cover (Manga / HQ / Book aesthetic)
 * for previously cached files that don't yet have an extracted PDF cover
 * or whose first page is blank.
 */
export function generateStylizedCoverDataUrl(params: {
  fileName: string;
  readingMode: ReadingMode;
}): string {
  const w = 240;
  const h = 336;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const seed = hashString(params.fileName);
  const title = formatDisplayTitle(params.fileName);

  if (params.readingMode === "manga") {
    // High-contrast Manga tankōbon cover
    const palettes = [
      ["#111218", "#27272A", "#E86F3A"],
      ["#0F172A", "#1E293B", "#38BDF8"],
      ["#18181B", "#3F3F46", "#F43F5E"],
    ];
    const [bg1, bg2, accent] = palettes[seed % palettes.length];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bg1);
    grad.addColorStop(1, bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle halftone screen dots
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let y = 12; y < h; y += 14) {
      for (let x = 14; x < w; x += 14) {
        ctx.beginPath();
        ctx.arc(x + ((y / 14) % 2) * 6, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dynamic manga speed slash band
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.lineTo(w, h * 0.46);
    ctx.lineTo(w, h * 0.54);
    ctx.lineTo(0, h * 0.7);
    ctx.closePath();
    ctx.fill();

    // Inner framing border
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  } else if (params.readingMode === "comic") {
    // Bold Western Comic Book cover
    const palettes = [
      ["#0E1B3D", "#1E3A8A", "#FACC15"],
      ["#3B0A18", "#881337", "#22D3EE"],
      ["#1F1235", "#4C1D95", "#FB923C"],
    ];
    const [bg1, bg2, accent] = palettes[seed % palettes.length];
    const grad = ctx.createRadialGradient(w * 0.65, h * 0.35, 16, w * 0.5, h * 0.5, h * 0.75);
    grad.addColorStop(0, bg2);
    grad.addColorStop(1, bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Comic action starburst rays
    ctx.save();
    ctx.translate(w * 0.62, h * 0.38);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -240);
      ctx.lineTo(10, -240);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Top issue bar
    ctx.fillStyle = accent;
    ctx.fillRect(14, 14, w - 28, 22);
    ctx.fillStyle = "#09090B";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText("EDIÇÃO HQ", 22, 29);

    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);
  } else {
    // Classic Literary Hardcover Book
    const palettes = [
      ["#1B2432", "#0F172A", "#E2B86B"],
      ["#1F2A24", "#0D1912", "#D6B26E"],
      ["#2C1D24", "#180F14", "#F2C57C"],
    ];
    const [bg1, bg2, gold] = palettes[seed % palettes.length];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bg1);
    grad.addColorStop(1, bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Gold editorial frame
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 18, w - 34, h - 36);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(25, 23, w - 44, h - 46);
  }

  // Book spine shadow along left edge
  const spineGrad = ctx.createLinearGradient(0, 0, 18, 0);
  spineGrad.addColorStop(0, "rgba(0,0,0,0.62)");
  spineGrad.addColorStop(0.55, "rgba(255,255,255,0.12)");
  spineGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 18, h);

  // Title typography
  ctx.fillStyle = "#F8FAFC";
  ctx.font =
    params.readingMode === "book"
      ? "bold 19px Georgia, serif"
      : "bold 19px sans-serif";
  ctx.textBaseline = "top";
  const lines = wrapTitleLines(ctx, title, w - 52, 4);
  const startY = params.readingMode === "comic" ? 64 : 52;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 28, startY + idx * 25);
  });

  // Footer badge
  const badgeText =
    params.readingMode === "manga"
      ? "MANGÁ"
      : params.readingMode === "comic"
        ? "HQ"
        : "LIVRO";
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(24, h - 42, 68, 22);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(24, h - 42, 68, 22);
  ctx.fillStyle = "#E4E4E7";
  ctx.font = "bold 10px monospace";
  ctx.fillText(badgeText, 34, h - 36);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

/**
 * Extracts a crisp cover thumbnail from the compiled Page 1 URL,
 * falling back to a stylized generated cover if page 1 is completely blank.
 */
export async function createCoverFromCompiledPage(params: {
  page1Url?: string;
  fileName: string;
  readingMode: ReadingMode;
}): Promise<string> {
  if (!params.page1Url) {
    return generateStylizedCoverDataUrl({
      fileName: params.fileName,
      readingMode: params.readingMode,
    });
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Falha ao ler capa da página 1"));
      el.src = params.page1Url!;
    });

    const maxW = 260;
    const maxH = 370;
    const scale = Math.min(
      1,
      maxW / Math.max(1, img.naturalWidth),
      maxH / Math.max(1, img.naturalHeight)
    );
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      return generateStylizedCoverDataUrl({
        fileName: params.fileName,
        readingMode: params.readingMode,
      });
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Detect if page 1 is virtually blank white; if so, generate a rich cover instead
    const sampleW = Math.min(64, w);
    const sampleH = Math.min(64, h);
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    const sCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    let hasVisualContent = true;
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
      const data = sCtx.getImageData(0, 0, sampleW, sampleH).data;
      let nonWhite = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 242 || data[i + 1] < 242 || data[i + 2] < 242) {
          nonWhite += 1;
        }
      }
      hasVisualContent = nonWhite > sampleW * sampleH * 0.015;
    }
    sampleCanvas.width = 0;
    sampleCanvas.height = 0;

    if (!hasVisualContent) {
      canvas.width = 0;
      canvas.height = 0;
      return generateStylizedCoverDataUrl({
        fileName: params.fileName,
        readingMode: params.readingMode,
      });
    }

    const coverDataUrl = canvas.toDataURL("image/jpeg", 0.86);
    canvas.width = 0;
    canvas.height = 0;
    return coverDataUrl;
  } catch {
    return generateStylizedCoverDataUrl({
      fileName: params.fileName,
      readingMode: params.readingMode,
    });
  }
}

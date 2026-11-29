import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

async function getPdfJs(): Promise<typeof import("pdfjs-dist")> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const [pdfjsLib, workerModule] = await Promise.all([
        import("pdfjs-dist/legacy/build/pdf.mjs"),
        import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
      return pdfjsLib as unknown as typeof import("pdfjs-dist");
    })();
  }
  return pdfjsPromise;
}

export interface RenderedPageResult {
  dataUrl: string;
  width: number;
  height: number;
}

export interface CompiledPageAsset {
  url: string;
  width: number;
  height: number;
  isObjectUrl: boolean;
}

export async function loadPdfFromFile(file: File): Promise<PDFDocumentProxy> {
  const pdfjsLib = await getPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapPacked: true,
  });
  return await loadingTask.promise;
}

export function revokeCompiledPages(
  pages: Record<number, CompiledPageAsset> | null | undefined
): void {
  if (!pages) return;
  Object.values(pages).forEach((entry) => {
    if (entry?.isObjectUrl && entry.url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(entry.url);
      } catch {
        // ignore
      }
    }
  });
}

function canvasToCompiledUrl(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<{ url: string; isObjectUrl: boolean }> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ url: URL.createObjectURL(blob), isObjectUrl: true });
          } else {
            resolve({
              url: canvas.toDataURL("image/jpeg", quality),
              isObjectUrl: false,
            });
          }
        },
        "image/jpeg",
        quality
      );
    } else {
      resolve({
        url: canvas.toDataURL("image/jpeg", quality),
        isObjectUrl: false,
      });
    }
  });
}

/**
 * Compiles/renders all PDF pages once up-front into compressed Blob URLs
 * using a bounded worker queue so subsequent page turns are 100% instant.
 */
export async function compileAllPdfPages(
  pdf: PDFDocumentProxy,
  options: {
    onProgress?: (completed: number, total: number) => void;
    signal?: AbortSignal;
  } = {}
): Promise<Record<number, CompiledPageAsset>> {
  const total = pdf.numPages;
  const results: Record<number, CompiledPageAsset> = {};

  if (total <= 0) return results;

  // Adaptive resolution keeps multi-hundred-page mangas/books fast and memory-safe
  const targetWidth =
    total <= 40 ? 1550 : total <= 120 ? 1350 : total <= 250 ? 1180 : 1000;
  const maxScale = total <= 60 ? 2.6 : 2.1;
  const quality = total <= 60 ? 0.9 : total <= 160 ? 0.85 : 0.8;

  const isMobile =
    typeof window !== "undefined" ? window.innerWidth < 768 : false;
  const concurrency = Math.min(total, isMobile ? 2 : 3);

  let nextPage = 1;
  let completed = 0;

  const worker = async () => {
    while (true) {
      if (options.signal?.aborted) {
        throw new DOMException("Compile aborted", "AbortError");
      }
      const pageNum = nextPage;
      nextPage += 1;
      if (pageNum > total) break;

      const page = await pdf.getPage(pageNum);
      if (options.signal?.aborted) {
        page.cleanup();
        throw new DOMException("Compile aborted", "AbortError");
      }

      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(
        maxScale,
        Math.max(0.5, targetWidth / Math.max(1, baseViewport.width))
      );
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) {
        throw new Error("Não foi possível inicializar o contexto 2D do canvas.");
      }

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const renderTask: RenderTask = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      });

      const onAbort = () => {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      try {
        await renderTask.promise;
      } finally {
        options.signal?.removeEventListener("abort", onAbort);
      }

      const encoded = await canvasToCompiledUrl(canvas, quality);
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();

      if (options.signal?.aborted) {
        if (encoded.isObjectUrl) {
          URL.revokeObjectURL(encoded.url);
        }
        throw new DOMException("Compile aborted", "AbortError");
      }

      results[pageNum] = {
        url: encoded.url,
        width: Math.floor(viewport.width),
        height: Math.floor(viewport.height),
        isObjectUrl: encoded.isObjectUrl,
      };

      completed += 1;
      options.onProgress?.(completed, total);

      // Yield briefly to keep the loader animation at 60fps
      await new Promise((r) => setTimeout(r, 0));
    }
  };

  try {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return results;
  } catch (err) {
    revokeCompiledPages(results);
    throw err;
  }
}

/**
 * Converts an already-compiled page image URL (Blob/Data URL) into a max-1024px
 * JPEG Base64 data URL for AI vision analysis without re-rendering the PDF page.
 */
export async function compiledUrlToAiBase64(imageUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("Falha ao preparar página compilada para análise."));
    el.src = imageUrl;
  });

  const maxDim = 1024;
  const scale = Math.min(
    1,
    maxDim / Math.max(1, img.naturalWidth, img.naturalHeight)
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Canvas 2D indisponível para análise.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

export async function renderPageToDataUrl(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  options: {
    targetWidth?: number;
    maxScale?: number;
    quality?: number;
    format?: "image/jpeg" | "image/png";
  } = {}
): Promise<RenderedPageResult> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  const desiredWidth = options.targetWidth ?? 1400;
  const maxScale = options.maxScale ?? 2.4;
  const scale = Math.min(maxScale, Math.max(0.5, desiredWidth / baseViewport.width));

  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Não foi possível inicializar o contexto 2D do canvas.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask: RenderTask = page.render({
    canvasContext: ctx,
    canvas,
    viewport,
  });

  await renderTask.promise;

  const format = options.format ?? "image/jpeg";
  const quality = options.quality ?? 0.92;
  const dataUrl = canvas.toDataURL(format, quality);

  // Release canvas memory promptly
  canvas.width = 0;
  canvas.height = 0;

  return {
    dataUrl,
    width: viewport.width,
    height: viewport.height,
  };
}

/**
 * Renders a PDF page constrained to at most 1024px in both width and height
 * before converting to JPEG Base64, minimizing payload size and Gemini API latency.
 */
export async function renderPageForAI(
  pdf: PDFDocumentProxy,
  pageNumber: number
): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });

  const maxDimension = 1024;
  const scale = Math.min(
    maxDimension / baseViewport.width,
    maxDimension / baseViewport.height,
    2.2
  );

  const viewport = page.getViewport({ scale: Math.max(0.25, scale) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(maxDimension, Math.max(1, Math.floor(viewport.width)));
  canvas.height = Math.min(maxDimension, Math.max(1, Math.floor(viewport.height)));

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Não foi possível inicializar o contexto 2D para análise.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask: RenderTask = page.render({
    canvasContext: ctx,
    canvas,
    viewport,
  });

  await renderTask.promise;

  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

export async function renderPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
  signal?: AbortSignal
): Promise<{ width: number; height: number }> {
  const page = await pdf.getPage(pageNumber);
  if (signal?.aborted) {
    throw new DOMException("Render aborted", "AbortError");
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale });

  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Canvas 2D indisponível.");
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  const renderTask = page.render({
    canvasContext: ctx,
    canvas,
    viewport,
  });

  const onAbort = () => {
    try {
      renderTask.cancel();
    } catch {
      // ignore
    }
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    await renderTask.promise;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }

  return {
    width: Math.floor(viewport.width),
    height: Math.floor(viewport.height),
  };
}

/**
 * Generates a real, self-contained 3-page comic/manga sample PDF in-browser
 * using pure PDF 1.4 binary assembly with embedded JPEG canvas artwork.
 */
export async function createDemoComicPdf(): Promise<File> {
  const pageWidth = 800;
  const pageHeight = 1120;

  const drawSpeechBubble = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    lines: string[],
    opts: { tailX?: number; tailY?: number; shout?: boolean } = {}
  ) => {
    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = opts.shout ? 5 : 3.5;

    ctx.beginPath();
    if (opts.shout) {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const spikes = 16;
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes;
        const rMod = i % 2 === 0 ? 1.06 : 0.88;
        const px = cx + Math.cos(angle) * (w / 2) * rMod;
        const py = cy + Math.sin(angle) * (h / 2) * rMod;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      ctx.roundRect(x, y, w, h, 26);
    }
    ctx.fill();
    ctx.stroke();

    if (opts.tailX !== undefined && opts.tailY !== undefined && !opts.shout) {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.42, y + h - 2);
      ctx.lineTo(opts.tailX, opts.tailY);
      ctx.lineTo(x + w * 0.58, y + h - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = "#111111";
    ctx.font = opts.shout ? "bold 24px sans-serif" : "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lineHeight = opts.shout ? 28 : 25;
    const totalH = lines.length * lineHeight;
    const startY = y + h / 2 - totalH / 2 + lineHeight / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + w / 2, startY + idx * lineHeight);
    });
    ctx.restore();
  };

  const drawPanelFrame = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    bg: string
  ) => {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#09090B";
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  };

  const pageBuilders: Array<(ctx: CanvasRenderingContext2D) => void> = [
    (ctx) => {
      ctx.fillStyle = "#FAF8F5";
      ctx.fillRect(0, 0, pageWidth, pageHeight);

      drawPanelFrame(ctx, 410, 40, 350, 480, "#1E293B");
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(585, 310, 75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(515, 380, 140, 138);
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(550, 300, 22, 8);
      ctx.fillRect(598, 300, 22, 8);

      drawSpeechBubble(ctx, 455, 65, 260, 105, ["O selo da torre", "rompeu-se agora!"], {
        tailX: 575,
        tailY: 220,
      });

      drawPanelFrame(ctx, 40, 40, 345, 480, "#334155");
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        ctx.beginPath();
        ctx.moveTo(40, 40 + i * 20);
        ctx.lineTo(385, 160 + i * 12);
        ctx.stroke();
      }
      drawSpeechBubble(ctx, 75, 90, 270, 110, ["Não olhe para trás.", "Corra para o abrigo!"], {
        tailX: 210,
        tailY: 255,
      });
      drawSpeechBubble(ctx, 90, 370, 235, 95, ["Entendido!"], {
        tailX: 260,
        tailY: 485,
      });

      drawPanelFrame(ctx, 40, 550, 720, 525, "#18181B");
      const cx = 400;
      const cy = 835;
      const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 290);
      grad.addColorStop(0, "#FEF08A");
      grad.addColorStop(0.35, "#F97316");
      grad.addColorStop(0.7, "#DC2626");
      grad.addColorStop(1, "rgba(24,24,27,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 290, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FEF9C3";
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const ang = (i * Math.PI) / 12;
        const rad = i % 2 === 0 ? 220 : 95;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      drawSpeechBubble(ctx, 440, 580, 280, 130, ["KABOOOM!!", "IMPACTO DIRETO!"], {
        shout: true,
      });
      drawSpeechBubble(ctx, 70, 910, 260, 100, ["O chão inteiro", "está tremendo!"], {
        tailX: 210,
        tailY: 1045,
      });
    },
    (ctx) => {
      ctx.fillStyle = "#FAF8F5";
      ctx.fillRect(0, 0, pageWidth, pageHeight);

      drawPanelFrame(ctx, 40, 40, 720, 360, "#27272A");
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(90, 360);
      ctx.quadraticCurveTo(410, 180, 710, 80);
      ctx.stroke();
      ctx.strokeStyle = "#FB923C";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(90, 360);
      ctx.quadraticCurveTo(410, 180, 710, 80);
      ctx.stroke();

      drawSpeechBubble(ctx, 460, 75, 255, 115, ["SLASH!!", "TÉCNICA RELÂMPAGO!"], {
        shout: true,
      });
      drawSpeechBubble(ctx, 75, 235, 255, 105, ["Impossível... ele", "cortou a onda de choque!"], {
        tailX: 205,
        tailY: 365,
      });

      drawPanelFrame(ctx, 40, 430, 345, 645, "#0F172A");
      drawSpeechBubble(ctx, 75, 465, 270, 110, ["Ainda não acabou.", "Prepare sua guarda."], {
        tailX: 220,
        tailY: 620,
      });

      drawPanelFrame(ctx, 415, 430, 345, 645, "#3F2E26");
      drawSpeechBubble(ctx, 450, 465, 275, 110, ["Desta vez eu não", "vou recuar nem um passo!"], {
        tailX: 590,
        tailY: 620,
      });
      drawSpeechBubble(ctx, 465, 895, 245, 105, ["A energia está", "concentrada na lâmina!"], {
        tailX: 580,
        tailY: 1030,
      });
    },
    (ctx) => {
      ctx.fillStyle = "#FAF8F5";
      ctx.fillRect(0, 0, pageWidth, pageHeight);

      drawPanelFrame(ctx, 40, 40, 720, 500, "#1E1B4B");
      ctx.fillStyle = "#FDE68A";
      ctx.beginPath();
      ctx.arc(620, 165, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#09090B";
      ctx.fillRect(40, 400, 720, 140);

      ctx.fillStyle = "#FEF3C7";
      ctx.strokeStyle = "#111111";
      ctx.lineWidth = 3;
      ctx.fillRect(70, 70, 340, 95);
      ctx.strokeRect(70, 70, 340, 95);
      ctx.fillStyle = "#111111";
      ctx.font = "bold 19px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Três horas depois do confronto,", 90, 108);
      ctx.fillText("a cidade finalmente silenciou.", 90, 138);

      drawSpeechBubble(ctx, 430, 290, 285, 100, ["Você conseguiu ouvir", "o sinal vindo do norte?"], {
        tailX: 560,
        tailY: 420,
      });

      drawPanelFrame(ctx, 40, 570, 720, 505, "#18181B");
      drawSpeechBubble(ctx, 435, 610, 275, 105, ["Sim. A jornada real", "começa ao amanhecer."], {
        tailX: 575,
        tailY: 755,
      });
      drawSpeechBubble(ctx, 80, 880, 295, 105, ["Então descanse agora.", "Amanhã cruzaremos o vale."], {
        tailX: 215,
        tailY: 1015,
      });
    },
  ];

  const pageImages: Array<{ bytes: Uint8Array; width: number; height: number }> = [];
  for (const builder of pageBuilders) {
    const canvas = document.createElement("canvas");
    canvas.width = pageWidth;
    canvas.height = pageHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    builder(ctx);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const base64 = dataUrl.split(",")[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    pageImages.push({ bytes, width: pageWidth, height: pageHeight });
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLength += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLength += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const offsets: number[] = [0];
  const numPages = pageImages.length;

  offsets.push(byteLength);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const pageObjIds: number[] = [];
  for (let i = 0; i < numPages; i++) {
    pageObjIds.push(3 + i * 3);
  }
  offsets.push(byteLength);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${numPages} >>\nendobj\n`
  );

  for (let i = 0; i < numPages; i++) {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;
    const { bytes, width, height } = pageImages[i];

    offsets.push(byteLength);
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    const streamCmd = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets.push(byteLength);
    pushStr(
      `${contentId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
    );

    offsets.push(byteLength);
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`
    );
    pushBytes(bytes);
    pushStr("\nendstream\nendobj\n");
  }

  const xrefOffset = byteLength;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjects; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const blob = new Blob(chunks as BlobPart[], { type: "application/pdf" });
  return new File([blob], "Koma_Demo_Acao_Manga.pdf", {
    type: "application/pdf",
  });
}

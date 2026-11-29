import type { BalloonShape, GuidedPanel } from "../types/reader";

interface ComponentStats {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  pixelCount: number;
  overlapCount: number;
  darkInterior: number;
  pixels: number[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar imagem para refino"));
    img.src = src;
  });
}

function clamp1000(v: number): number {
  return Math.max(0, Math.min(1000, Math.round(v)));
}

function boxesCloseOrOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
  gap = 10
): boolean {
  return !(
    a.maxX + gap < b.minX ||
    b.maxX + gap < a.minX ||
    a.maxY + gap < b.minY ||
    b.maxY + gap < a.minY
  );
}

/**
 * Refines AI-detected speech balloon bounding boxes using connected-component
 * pixel analysis on the rendered comic page.
 * Supports balloons that cross panel borders/gutters by:
 * - Merging split light lobes separated by a thin panel divider line
 * - Never trimming across dark lettering strokes
 * - Never shrinking away dark text inside the original AI bounding box
 */
export async function refineBalloonPanelsFromImage(
  imageDataUrl: string,
  panels: GuidedPanel[]
): Promise<GuidedPanel[]> {
  if (!panels.some((p) => p.category === "balao")) {
    return panels;
  }

  try {
    const img = await loadImage(imageDataUrl);
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(32, Math.round(img.naturalWidth * scale));
    const h = Math.max(32, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return panels;

    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    // Release canvas allocation promptly
    canvas.width = 0;
    canvas.height = 0;

    const totalPixels = w * h;
    const isLight = new Uint8Array(totalPixels);
    const isDark = new Uint8Array(totalPixels);

    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
      const lum = (r * 299 + g * 587 + b * 114) / 1000;

      if (lum >= 186 && maxC - minC <= 52) {
        isLight[i] = 1;
      } else if (lum <= 122) {
        isDark[i] = 1;
      }
    }

    const visited = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);

    return panels.map((panel) => {
      if (panel.category !== "balao") return panel;

      const [ymin, xmin, ymax, xmax] = panel.box_2d;
      const px1 = Math.max(0, Math.floor((xmin / 1000) * w));
      const py1 = Math.max(0, Math.floor((ymin / 1000) * h));
      const px2 = Math.min(w - 1, Math.ceil((xmax / 1000) * w));
      const py2 = Math.min(h - 1, Math.ceil((ymax / 1000) * h));

      const aiW = Math.max(8, px2 - px1 + 1);
      const aiH = Math.max(8, py2 - py1 + 1);

      // Search slightly past AI edges (10px) in case AI stopped at a panel border
      const searchX1 = Math.max(0, px1 - 10);
      const searchY1 = Math.max(0, py1 - 10);
      const searchX2 = Math.min(w - 1, px2 + 10);
      const searchY2 = Math.min(h - 1, py2 + 10);

      visited.fill(0);
      const candidates: ComponentStats[] = [];

      for (let sy = searchY1; sy <= searchY2; sy += 2) {
        for (let sx = searchX1; sx <= searchX2; sx += 2) {
          const startIdx = sy * w + sx;
          if (!isLight[startIdx] || visited[startIdx]) continue;

          let head = 0;
          let tail = 0;
          queue[tail++] = startIdx;
          visited[startIdx] = 1;

          let minX = sx;
          let maxX = sx;
          let minY = sy;
          let maxY = sy;
          let overlapCount = 0;
          let leaked = false;
          const compPixels: number[] = [];

          while (head < tail) {
            const curr = queue[head++];
            const cx = curr % w;
            const cy = (curr - cx) / w;

            compPixels.push(curr);
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
            if (cx >= px1 && cx <= px2 && cy >= py1 && cy <= py2) {
              overlapCount++;
            }

            // Guard against open outlines leaking into whole page background/gutters
            if (
              compPixels.length > totalPixels * 0.28 ||
              maxX - minX > w * 0.84 ||
              maxY - minY > h * 0.68
            ) {
              leaked = true;
            }

            if (cx > 0) {
              const n = curr - 1;
              if (isLight[n] && !visited[n]) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
            if (cx + 1 < w) {
              const n = curr + 1;
              if (isLight[n] && !visited[n]) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
            if (cy > 0) {
              const n = curr - w;
              if (isLight[n] && !visited[n]) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
            if (cy + 1 < h) {
              const n = curr + w;
              if (isLight[n] && !visited[n]) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
          }

          if (!leaked && compPixels.length >= 90 && overlapCount > 0) {
            const cw = Math.max(1, maxX - minX + 1);
            const ch = Math.max(1, maxY - minY + 1);
            let darkInterior = 0;
            const innerX1 = minX + Math.floor(cw * 0.1);
            const innerX2 = maxX - Math.floor(cw * 0.1);
            const innerY1 = minY + Math.floor(ch * 0.1);
            const innerY2 = maxY - Math.floor(ch * 0.1);
            for (let y = innerY1; y <= innerY2; y++) {
              for (let x = innerX1; x <= innerX2; x++) {
                if (isDark[y * w + x]) darkInterior++;
              }
            }

            candidates.push({
              minX,
              minY,
              maxX,
              maxY,
              pixelCount: compPixels.length,
              overlapCount,
              darkInterior,
              pixels: compPixels,
            });
          }
        }
      }

      if (candidates.length === 0) {
        return panel;
      }

      // Score candidates by size + AI overlap + dark lettering inside
      let best: ComponentStats | null = null;
      let bestScore = -1;

      for (const c of candidates) {
        const cw = Math.max(1, c.maxX - c.minX + 1);
        const ch = Math.max(1, c.maxY - c.minY + 1);
        if (cw < 16 || ch < 12) continue;

        const textBonus = c.darkInterior > 10 ? 1.85 : 0.45;
        // Allow balloons that were clipped by a panel border to expand naturally up to ~3.4x AI box
        const sizeRatioPenalty =
          cw > aiW * 3.5 || ch > aiH * 3.5 ? 0.35 : 1.0;
        const score =
          (c.pixelCount * 0.65 + c.overlapCount * 1.25) *
          textBonus *
          sizeRatioPenalty;

        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }

      if (!best) {
        return panel;
      }

      // Merge any sibling light lobe that was split by a panel divider line crossing the balloon
      let mergedMinX = best.minX;
      let mergedMinY = best.minY;
      let mergedMaxX = best.maxX;
      let mergedMaxY = best.maxY;
      const mergedPixels = [...best.pixels];

      const aiBox = { minX: px1, minY: py1, maxX: px2, maxY: py2 };
      for (const sibling of candidates) {
        if (sibling === best) continue;
        if (sibling.darkInterior < 8) continue;

        const siblingArea =
          (sibling.maxX - sibling.minX + 1) * (sibling.maxY - sibling.minY + 1);
        const overlapsAiWell = sibling.overlapCount >= siblingArea * 0.15;
        const touchesPrimary = boxesCloseOrOverlap(
          {
            minX: mergedMinX,
            minY: mergedMinY,
            maxX: mergedMaxX,
            maxY: mergedMaxY,
          },
          sibling,
          10
        );

        if (
          (overlapsAiWell || touchesPrimary) &&
          boxesCloseOrOverlap(aiBox, sibling, 10)
        ) {
          mergedMinX = Math.min(mergedMinX, sibling.minX);
          mergedMinY = Math.min(mergedMinY, sibling.minY);
          mergedMaxX = Math.max(mergedMaxX, sibling.maxX);
          mergedMaxY = Math.max(mergedMaxY, sibling.maxY);
          mergedPixels.push(...sibling.pixels);
        }
      }

      // Trim only ultra-thin 1D pointer tails (<6% thickness) AND never trim columns/rows with text ink
      const bw = mergedMaxX - mergedMinX + 1;
      const bh = mergedMaxY - mergedMinY + 1;
      const colCounts = new Int32Array(bw);
      const rowCounts = new Int32Array(bh);

      for (const idx of mergedPixels) {
        const cx = idx % w;
        const cy = (idx - cx) / w;
        colCounts[cx - mergedMinX]++;
        rowCounts[cy - mergedMinY]++;
      }

      let peakCol = 1;
      for (let x = 0; x < bw; x++) if (colCounts[x] > peakCol) peakCol = colCounts[x];
      let peakRow = 1;
      for (let y = 0; y < bh; y++) if (rowCounts[y] > peakRow) peakRow = rowCounts[y];

      const colThresh = Math.max(2, Math.floor(peakCol * 0.06));
      const rowThresh = Math.max(2, Math.floor(peakRow * 0.06));

      const hasDarkInCol = (x: number) => {
        let count = 0;
        const yStart = mergedMinY + Math.floor(bh * 0.12);
        const yEnd = mergedMaxY - Math.floor(bh * 0.12);
        for (let y = yStart; y <= yEnd; y++) {
          if (isDark[y * w + x]) {
            count++;
            if (count >= 2) return true;
          }
        }
        return false;
      };

      const hasDarkInRow = (y: number) => {
        let count = 0;
        const xStart = mergedMinX + Math.floor(bw * 0.12);
        const xEnd = mergedMaxX - Math.floor(bw * 0.12);
        for (let x = xStart; x <= xEnd; x++) {
          if (isDark[y * w + x]) {
            count++;
            if (count >= 2) return true;
          }
        }
        return false;
      };

      let trimX1 = mergedMinX;
      let trimX2 = mergedMaxX;
      while (
        trimX1 < trimX2 - 16 &&
        colCounts[trimX1 - mergedMinX] < colThresh &&
        !hasDarkInCol(trimX1)
      ) {
        trimX1++;
      }
      while (
        trimX2 > trimX1 + 16 &&
        colCounts[trimX2 - mergedMinX] < colThresh &&
        !hasDarkInCol(trimX2)
      ) {
        trimX2--;
      }

      let trimY1 = mergedMinY;
      let trimY2 = mergedMaxY;
      while (
        trimY1 < trimY2 - 14 &&
        rowCounts[trimY1 - mergedMinY] < rowThresh &&
        !hasDarkInRow(trimY1)
      ) {
        trimY1++;
      }
      while (
        trimY2 > trimY1 + 14 &&
        rowCounts[trimY2 - mergedMinY] < rowThresh &&
        !hasDarkInRow(trimY2)
      ) {
        trimY2--;
      }

      if (trimX2 - trimX1 < bw * 0.45) {
        trimX1 = mergedMinX;
        trimX2 = mergedMaxX;
      }
      if (trimY2 - trimY1 < bh * 0.45) {
        trimY1 = mergedMinY;
        trimY2 = mergedMaxY;
      }

      // Guard: Never shrink away part of Gemini's original box if dark lettering exists outside our trimmed edges
      // (protects cross-panel balloons or colored/shaded balloons where white flood-fill stopped early)
      const checkEdgeHasText = (x1: number, y1: number, x2: number, y2: number) => {
        let darkCount = 0;
        for (let y = Math.max(0, y1); y <= Math.min(h - 1, y2); y++) {
          for (let x = Math.max(0, x1); x <= Math.min(w - 1, x2); x++) {
            if (isDark[y * w + x]) {
              darkCount++;
              if (darkCount >= 14) return true;
            }
          }
        }
        return false;
      };

      if (px1 < trimX1 - 6 && checkEdgeHasText(px1 + 2, py1 + 3, trimX1 - 2, py2 - 3)) {
        trimX1 = Math.min(trimX1, px1);
      }
      if (px2 > trimX2 + 6 && checkEdgeHasText(trimX2 + 2, py1 + 3, px2 - 2, py2 - 3)) {
        trimX2 = Math.max(trimX2, px2);
      }
      if (py1 < trimY1 - 6 && checkEdgeHasText(px1 + 3, py1 + 2, px2 - 3, trimY1 - 2)) {
        trimY1 = Math.min(trimY1, py1);
      }
      if (py2 > trimY2 + 6 && checkEdgeHasText(px1 + 3, trimY2 + 2, px2 - 3, py2 - 2)) {
        trimY2 = Math.max(trimY2, py2);
      }

      // Measure fill ratio inside final box to classify oval vs rectangle
      const tw = Math.max(1, trimX2 - trimX1 + 1);
      const th = Math.max(1, trimY2 - trimY1 + 1);
      let solidInside = 0;
      for (let y = trimY1; y <= trimY2; y++) {
        for (let x = trimX1; x <= trimX2; x++) {
          const k = y * w + x;
          if (isLight[k] || isDark[k]) solidInside++;
        }
      }
      const fillRatio = solidInside / (tw * th);

      let refinedShape: BalloonShape = panel.shape ?? "oval";
      if (panel.shape !== "cloud" && panel.shape !== "burst") {
        refinedShape = fillRatio >= 0.85 ? "rectangle" : "oval";
      }

      // Include generous ~8px outer margin so black outline & edge letters stay completely unclipped
      const marginPx = 8;
      const outX1 = Math.max(0, trimX1 - marginPx);
      const outY1 = Math.max(0, trimY1 - marginPx);
      const outX2 = Math.min(w - 1, trimX2 + marginPx);
      const outY2 = Math.min(h - 1, trimY2 + marginPx);

      return {
        ...panel,
        shape: refinedShape,
        box_2d: [
          clamp1000((outY1 / h) * 1000),
          clamp1000((outX1 / w) * 1000),
          clamp1000(((outY2 + 1) / h) * 1000),
          clamp1000(((outX2 + 1) / w) * 1000),
        ],
      };
    });
  } catch {
    return panels;
  }
}

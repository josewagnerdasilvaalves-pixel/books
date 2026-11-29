import React, { useId } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { BalloonShape, BookFilter, GuidedPanel } from "../types/reader";
import {
  buildPageImageFilterCss,
  getBlueLightMultiplyColor,
  getBlueLightSoftTintColor,
  getKindleOverlayStyle,
} from "../utils/visionFilters";

interface GuidedBalloonPopoutProps {
  panel: GuidedPanel | null;
  pageNumber: number;
  pageImageUrl: string | undefined;
  imgWidth: number;
  imgHeight: number;
  pageWidth: number;
  pageHeight: number;
  pageOffsetX: number;
  viewportSize: { width: number; height: number };
  bookFilter: BookFilter;
  blueLightFilter: number;
  pageBrightness: number;
  stepIndex: number;
  totalSteps: number;
  onAdvance: () => void;
  onClose: () => void;
}

function resolveBalloonShape(panel: GuidedPanel): BalloonShape {
  if (
    panel.category === "quadro" ||
    panel.shape === "rectangle" ||
    panel.emotion === "narration"
  ) {
    return "rectangle";
  }
  if (
    panel.shape === "burst" ||
    panel.category === "impacto" ||
    panel.emotion === "shout" ||
    panel.emotion === "impact"
  ) {
    return "burst";
  }
  if (panel.shape === "cloud") {
    return "cloud";
  }
  return "oval";
}

function buildCloudPath(
  vx: number,
  vy: number,
  vw: number,
  vh: number
): string {
  const insetX = vw * 0.014;
  const insetY = vh * 0.014;
  const rx = (vw - insetX * 2) / 2;
  const ry = (vh - insetY * 2) / 2;
  const cx = vx + vw / 2;
  const cy = vy + vh / 2;
  const bumps = 14;
  const pts: string[] = [];

  for (let i = 0; i < bumps; i++) {
    const a1 = (i / bumps) * Math.PI * 2;
    const aMid = ((i + 0.5) / bumps) * Math.PI * 2;
    const a2 = ((i + 1) / bumps) * Math.PI * 2;

    const x1 = cx + Math.cos(a1) * rx * 0.985;
    const y1 = cy + Math.sin(a1) * ry * 0.985;
    const ctrlX = cx + Math.cos(aMid) * rx * 1.04;
    const ctrlY = cy + Math.sin(aMid) * ry * 1.04;
    const x2 = cx + Math.cos(a2) * rx * 0.985;
    const y2 = cy + Math.sin(a2) * ry * 0.985;

    if (i === 0) pts.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)}`);
    pts.push(
      `Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
    );
  }
  pts.push("Z");
  return pts.join(" ");
}

function buildBurstPath(
  vx: number,
  vy: number,
  vw: number,
  vh: number
): string {
  const cx = vx + vw / 2;
  const cy = vy + vh / 2;
  const rx = vw / 2;
  const ry = vh / 2;
  const spikes = 18;
  const pts: string[] = [];

  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i * Math.PI) / spikes;
    const rFactor = i % 2 === 0 ? 0.998 : 0.945;
    const px = cx + Math.cos(angle) * rx * rFactor;
    const py = cy + Math.sin(angle) * ry * rFactor;
    pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  pts.push("Z");
  return pts.join(" ");
}

export const GuidedBalloonPopout: React.FC<GuidedBalloonPopoutProps> = ({
  panel,
  pageNumber,
  pageImageUrl,
  imgWidth,
  imgHeight,
  pageWidth,
  pageHeight,
  pageOffsetX,
  viewportSize,
  bookFilter,
  blueLightFilter,
  pageBrightness,
  stepIndex,
  totalSteps,
  onAdvance,
  onClose,
}) => {
  const reactId = useId();

  if (!panel || !pageImageUrl || imgWidth <= 0 || imgHeight <= 0) {
    return null;
  }

  const imageFilterCss = buildPageImageFilterCss({ bookFilter, pageBrightness });
  const kindleOverlayStyle = getKindleOverlayStyle(bookFilter);
  const blueLightMultiply = getBlueLightMultiplyColor(blueLightFilter);
  const blueLightSoftTint = getBlueLightSoftTintColor(blueLightFilter);

  const shape = resolveBalloonShape(panel);
  const isFrame = panel.category === "quadro";

  const [rawYmin, rawXmin, rawYmax, rawXmax] = panel.box_2d;
  const rawW1000 = Math.max(12, rawXmax - rawXmin);
  const rawH1000 = Math.max(12, rawYmax - rawYmin);

  // Generous safety padding so balloons crossing into adjacent panels stay 100% unclipped
  const padX =
    shape === "rectangle"
      ? isFrame
        ? 8
        : 16
      : Math.min(48, Math.max(24, Math.round(rawW1000 * 0.095)));
  const padY =
    shape === "rectangle"
      ? isFrame
        ? 8
        : 16
      : Math.min(44, Math.max(22, Math.round(rawH1000 * 0.095)));

  const cYmin = Math.max(0, rawYmin - padY);
  const cXmin = Math.max(0, rawXmin - padX);
  const cYmax = Math.min(1000, rawYmax + padY);
  const cXmax = Math.min(1000, rawXmax + padX);

  const fracW = Math.max(0.02, (cXmax - cXmin) / 1000);
  const fracH = Math.max(0.02, (cYmax - cYmin) / 1000);

  // Exact crop box in image pixel space
  const vx = (cXmin / 1000) * imgWidth;
  const vy = (cYmin / 1000) * imgHeight;
  const vw = fracW * imgWidth;
  const vh = fracH * imgHeight;

  // Match aspect ratio strictly to the cropped image pixels so nothing gets cropped
  const pixelAspect = vw / Math.max(1, vh);

  // Original balloon size on screen
  const origW = Math.max(16, fracW * pageWidth);

  const maxPopW = Math.min(
    viewportSize.width * (viewportSize.width < 640 ? 0.9 : 0.78),
    isFrame ? 780 : 620
  );
  const maxPopH = Math.min(
    viewportSize.height * (isFrame ? 0.68 : 0.58),
    isFrame ? 580 : 460
  );

  let fitW = maxPopW;
  let fitH = fitW / pixelAspect;
  if (fitH > maxPopH) {
    fitH = maxPopH;
    fitW = fitH * pixelAspect;
  }

  const maxUpscale = isFrame ? 2.5 : 4.5;
  const minUpscale = 1.3;
  const clampedScale = Math.max(
    minUpscale,
    Math.min(maxUpscale, fitW / origW)
  );

  let popW = Math.min(viewportSize.width * 0.92, origW * clampedScale);
  let popH = popW / pixelAspect;
  if (popH > viewportSize.height * 0.7) {
    popH = viewportSize.height * 0.7;
    popW = popH * pixelAspect;
  }

  const roundedW = Math.max(80, Math.round(popW));
  const roundedH = Math.max(60, Math.round(popH));

  // Origin offset relative to viewport center (so balloon grows from its real spot on the page)
  const originRelX = ((cXmin + cXmax) / 2000 - 0.5) * pageWidth + pageOffsetX;
  const originRelY = ((cYmin + cYmax) / 2000 - 0.5) * pageHeight;
  const initialScale = Math.max(
    0.2,
    Math.min(0.92, origW / Math.max(1, roundedW))
  );

  const isImpact =
    panel.category === "impacto" ||
    panel.emotion === "impact" ||
    panel.emotion === "shout";

  const clipId = `balloon-clip-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const strokeWidth = Math.max(2.5, Math.min(vw, vh) * 0.014);
  const strokeColor = isImpact
    ? "#E86F3A"
    : isFrame
      ? "rgba(255,255,255,0.45)"
      : "rgba(253,230,138,0.88)";

  // Gentle super-ellipse radii preserve corner text even on wide or cross-panel speech balloons
  const ovalRx = vw * (pixelAspect > 1.35 ? 0.16 : 0.24);
  const ovalRy = vh * 0.26;
  const rectRx = Math.min(vw, vh) * 0.045;

  const customPath =
    shape === "cloud"
      ? buildCloudPath(vx, vy, vw, vh)
      : shape === "burst"
        ? buildBurstPath(vx, vy, vw, vh)
        : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-6">
      <AnimatePresence mode="wait">
        <motion.div
          key={`pop-${pageNumber}-${panel.order}-${panel.category}-${stepIndex}`}
          initial={{
            x: originRelX,
            y: originRelY,
            scale: initialScale,
            opacity: 0.45,
          }}
          animate={{
            x: 0,
            y: -14,
            scale: 1,
            opacity: 1,
          }}
          exit={{
            x: originRelX * 0.5,
            y: originRelY * 0.5,
            scale: Math.max(0.28, initialScale),
            opacity: 0,
          }}
          transition={{
            type: "spring",
            stiffness: 270,
            damping: 25,
            mass: 0.8,
          }}
          onClick={(e) => {
            e.stopPropagation();
            onAdvance();
          }}
          title="Toque no balão ampliado para avançar"
          className="pointer-events-auto relative group cursor-pointer select-none"
          style={{
            width: roundedW,
            height: roundedH,
          }}
        >
          {/* Balloon-shaped Clipped SVG + Matching Contour Border & Drop Shadow */}
          <svg
            viewBox={`${vx} ${vy} ${vw} ${vh}`}
            width={roundedW}
            height={roundedH}
            preserveAspectRatio="xMidYMid meet"
            className={`w-full h-full block overflow-visible ${
              isImpact
                ? "drop-shadow-[0_24px_65px_rgba(232,111,58,0.42)]"
                : "drop-shadow-[0_28px_72px_rgba(0,0,0,0.94)]"
            }`}
            aria-label={`Balão ampliado ${stepIndex + 1} de ${totalSteps}`}
          >
            <defs>
              <clipPath id={clipId}>
                {customPath ? (
                  <path d={customPath} />
                ) : shape === "oval" ? (
                  <rect
                    x={vx}
                    y={vy}
                    width={vw}
                    height={vh}
                    rx={ovalRx}
                    ry={ovalRy}
                  />
                ) : (
                  <rect
                    x={vx}
                    y={vy}
                    width={vw}
                    height={vh}
                    rx={rectRx}
                    ry={rectRx}
                  />
                )}
              </clipPath>
            </defs>

            <g clipPath={`url(#${clipId})`}>
              <image
                href={pageImageUrl}
                x={0}
                y={0}
                width={imgWidth}
                height={imgHeight}
                preserveAspectRatio="none"
                style={imageFilterCss ? { filter: imageFilterCss } : undefined}
              />
              {kindleOverlayStyle && (
                <rect
                  x={vx}
                  y={vy}
                  width={vw}
                  height={vh}
                  fill={kindleOverlayStyle.backgroundColor as string}
                  style={{ mixBlendMode: "multiply" }}
                />
              )}
              {blueLightMultiply && (
                <rect
                  x={vx}
                  y={vy}
                  width={vw}
                  height={vh}
                  fill={blueLightMultiply}
                  style={{ mixBlendMode: "multiply" }}
                />
              )}
              {blueLightSoftTint && (
                <rect
                  x={vx}
                  y={vy}
                  width={vw}
                  height={vh}
                  fill={blueLightSoftTint}
                />
              )}
            </g>

            {customPath ? (
              <path
                d={customPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
              />
            ) : shape === "oval" ? (
              <rect
                x={vx}
                y={vy}
                width={vw}
                height={vh}
                rx={ovalRx}
                ry={ovalRy}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
              />
            ) : (
              <rect
                x={vx}
                y={vy}
                width={vw}
                height={vh}
                rx={rectRx}
                ry={rectRx}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
              />
            )}
          </svg>

          {/* Outer Step Indicator & Close Button placed OUTSIDE the balloon so text is never covered */}
          <div className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#121216]/95 backdrop-blur-md border border-white/15 shadow-lg text-[10px] font-mono-num text-zinc-200">
            {stepIndex + 1}/{totalSteps}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar ampliação do balão"
            title="Fechar ampliação"
            className="pointer-events-auto absolute -top-3 -right-2 w-7 h-7 rounded-full bg-[#121216]/95 hover:bg-black border border-white/20 shadow-lg flex items-center justify-center text-zinc-200 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

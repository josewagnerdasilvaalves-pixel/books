import React from "react";
import { motion } from "motion/react";
import type { GuidedPanel } from "../types/reader";

interface GuidedViewLayerProps {
  panel: GuidedPanel | null;
  pageKey: string;
}

export const GuidedViewLayer: React.FC<GuidedViewLayerProps> = ({
  panel,
  pageKey,
}) => {
  if (!panel) return null;

  const [rawYmin, rawXmin, rawYmax, rawXmax] = panel.box_2d;
  const isRect =
    panel.category === "quadro" ||
    panel.shape === "rectangle" ||
    panel.emotion === "narration";
  const rawW = Math.max(12, rawXmax - rawXmin);
  const rawH = Math.max(12, rawYmax - rawYmin);

  const padX = isRect
    ? panel.category === "quadro"
      ? 8
      : 16
    : Math.min(48, Math.max(24, Math.round(rawW * 0.095)));
  const padY = isRect
    ? panel.category === "quadro"
      ? 8
      : 16
    : Math.min(44, Math.max(22, Math.round(rawH * 0.095)));

  const ymin = Math.max(0, rawYmin - padY);
  const xmin = Math.max(0, rawXmin - padX);
  const ymax = Math.min(1000, rawYmax + padY);
  const xmax = Math.min(1000, rawXmax + padX);

  const w = Math.max(20, xmax - xmin);
  const h = Math.max(20, ymax - ymin);

  const maskId = `koma-spotlight-${pageKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const isImpact =
    panel.category === "impacto" ||
    panel.emotion === "impact" ||
    panel.emotion === "shout";

  const rx = isRect ? 8 : Math.round(w * 0.22);
  const ry = isRect ? 8 : Math.round(h * 0.26);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* Dark Dimming Spotlight Overlay with SVG Cutout */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="1000" height="1000" fill="white" />
            <rect
              x={xmin}
              y={ymin}
              width={w}
              height={h}
              rx={rx}
              ry={ry}
              fill="black"
            />
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="1000"
          height="1000"
          fill="rgba(4, 4, 8, 0.58)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Crisp Illuminated Spotlight Border around the Active Balloon/Panel */}
      <motion.div
        key={`${pageKey}-${panel.order}-${panel.category}`}
        initial={{ opacity: 0.35, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        style={{
          top: `${ymin / 10}%`,
          left: `${xmin / 10}%`,
          width: `${w / 10}%`,
          height: `${h / 10}%`,
          borderRadius: isRect ? "0.75rem" : "24% / 28%",
        }}
        className={`absolute border-2 ${
          isImpact
            ? "border-[#E86F3A] shadow-[0_0_32px_rgba(232,111,58,0.65)]"
            : panel.category === "quadro"
              ? "border-zinc-200/85 shadow-[0_0_24px_rgba(255,255,255,0.25)]"
              : "border-amber-200/90 shadow-[0_0_28px_rgba(253,230,138,0.45)]"
        }`}
      />
    </div>
  );
};

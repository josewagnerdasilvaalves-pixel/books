import type { CSSProperties } from "react";
import type { BookFilter } from "../types/reader";

export interface VisionFilterConfig {
  bookFilter: BookFilter;
  blueLightFilter: number; // 0 to 80 (%)
  pageBrightness: number; // 55 to 100 (%)
}

export const BOOK_FILTER_META: Record<
  BookFilter,
  {
    id: BookFilter;
    label: string;
    shortLabel: string;
    description: string;
    swatchBg: string;
    swatchBorder: string;
  }
> = {
  none: {
    id: "none",
    label: "Original",
    shortLabel: "Original",
    description: "Cores e contraste naturais do PDF",
    swatchBg: "bg-white",
    swatchBorder: "border-zinc-400",
  },
  kindle: {
    id: "kindle",
    label: "Kindle E-Ink",
    shortLabel: "Kindle",
    description: "Papel fosco sem brilho azul, ideal para leitura longa",
    swatchBg: "bg-[#DFD8C8]",
    swatchBorder: "border-[#B8AE98]",
  },
  sepia: {
    id: "sepia",
    label: "Sépia",
    shortLabel: "Sépia",
    description: "Tom quente clássico de papel envelhecido",
    swatchBg: "bg-[#E8D7B9]",
    swatchBorder: "border-[#C4AB80]",
  },
  night: {
    id: "night",
    label: "Noturno",
    shortLabel: "Noturno",
    description: "Fundo escuro fosco para ambientes sem luz",
    swatchBg: "bg-[#1A1A1E]",
    swatchBorder: "border-zinc-600",
  },
};

export function buildPageImageFilterCss({
  bookFilter,
  pageBrightness,
}: Pick<VisionFilterConfig, "bookFilter" | "pageBrightness">): string {
  const parts: string[] = [];

  switch (bookFilter) {
    case "kindle":
      // E-Ink Carta profile: removes harsh RGB glare, softens pure white into matte paper, keeps ink crisp
      parts.push("grayscale(0.96) sepia(0.14) contrast(1.06) brightness(0.88)");
      break;
    case "sepia":
      parts.push("sepia(0.52) contrast(1.02) brightness(0.91)");
      break;
    case "night":
      parts.push("invert(0.90) hue-rotate(180deg) contrast(1.04) brightness(0.90)");
      break;
    case "none":
    default:
      break;
  }

  const clampedBrightness = Math.max(55, Math.min(100, pageBrightness));
  if (clampedBrightness < 100) {
    parts.push(`brightness(${(clampedBrightness / 100).toFixed(2)})`);
  }

  return parts.join(" ");
}

export function getKindleOverlayStyle(bookFilter: BookFilter): CSSProperties | null {
  if (bookFilter === "kindle") {
    return {
      backgroundColor: "rgba(228, 220, 200, 0.30)",
      mixBlendMode: "multiply",
      boxShadow: "inset 0 0 32px rgba(38, 32, 22, 0.14)",
    };
  }
  if (bookFilter === "sepia") {
    return {
      backgroundColor: "rgba(244, 222, 182, 0.20)",
      mixBlendMode: "multiply",
    };
  }
  return null;
}

export function getBlueLightMultiplyColor(blueLightFilter: number): string | null {
  const clamped = Math.max(0, Math.min(80, blueLightFilter));
  if (clamped <= 0) return null;
  const alpha = (clamped / 100) * 0.56;
  return `rgba(255, 174, 82, ${alpha.toFixed(3)})`;
}

export function getBlueLightSoftTintColor(blueLightFilter: number): string | null {
  const clamped = Math.max(0, Math.min(80, blueLightFilter));
  if (clamped <= 0) return null;
  const alpha = (clamped / 100) * 0.08;
  return `rgba(255, 162, 68, ${alpha.toFixed(3)})`;
}

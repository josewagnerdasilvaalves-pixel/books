import React from "react";
import { motion } from "motion/react";

interface BookCompileLoaderProps {
  percent: number;
  currentPage: number;
  totalPages: number;
  statusLabel?: string;
  fileName?: string;
}

export const BookCompileLoader: React.FC<BookCompileLoaderProps> = ({
  percent,
  currentPage,
  totalPages,
  statusLabel,
  fileName,
}) => {
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Compilando páginas do arquivo: ${clampedPercent}%`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080D]/86 backdrop-blur-md px-4 select-none"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        {/* Small Animated Open Book with Flipping Pages in Center */}
        <div
          className="relative w-20 h-14 flex items-center justify-center"
          style={{ perspective: "420px" }}
          aria-hidden="true"
        >
          {/* Left Cover + Static Page Stack */}
          <div className="w-9 h-12 rounded-l-md bg-[#181920] border border-[#E86F3A]/60 border-r-0 shadow-[0_6px_18px_rgba(0,0,0,0.65)] relative overflow-hidden">
            <div className="absolute inset-y-1 left-1 right-0.5 rounded-l-sm bg-zinc-200/90 border-r border-zinc-400/50">
              <div className="mt-2 mx-1.5 h-0.5 rounded bg-zinc-400/70" />
              <div className="mt-1.5 mx-1.5 h-0.5 rounded bg-zinc-400/55" />
              <div className="mt-1.5 mx-1.5 h-0.5 w-3/4 rounded bg-zinc-400/45" />
            </div>
          </div>

          {/* Center Spine */}
          <div className="w-1 h-12 bg-[#E86F3A] rounded-full z-20 shadow-[0_0_12px_rgba(232,111,58,0.55)]" />

          {/* Right Cover + Static Page Stack */}
          <div className="w-9 h-12 rounded-r-md bg-[#181920] border border-[#E86F3A]/60 border-l-0 shadow-[0_6px_18px_rgba(0,0,0,0.65)] relative overflow-hidden">
            <div className="absolute inset-y-1 right-1 left-0.5 rounded-r-sm bg-zinc-100/95 border-l border-zinc-300/60">
              <div className="mt-2 mx-1.5 h-0.5 rounded bg-zinc-400/70" />
              <div className="mt-1.5 mx-1.5 h-0.5 rounded bg-zinc-400/55" />
              <div className="mt-1.5 mx-1.5 h-0.5 w-2/3 rounded bg-zinc-400/45" />
            </div>
          </div>

          {/* 3 Animated Turning Leaves inside the Book */}
          {[0, 1, 2].map((leafIdx) => (
            <motion.div
              key={leafIdx}
              initial={{ rotateY: 0, opacity: 0.95 }}
              animate={{
                rotateY: [0, -172, -172],
                opacity: [0.95, 0.98, 0],
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                delay: leafIdx * 0.48,
                ease: [0.42, 0, 0.22, 1],
                times: [0, 0.78, 1],
              }}
              style={{
                transformOrigin: "left center",
                transformStyle: "preserve-3d",
              }}
              className="absolute left-1/2 top-1.5 w-8 h-11 rounded-r-sm bg-gradient-to-r from-zinc-200 to-white border border-zinc-300/80 shadow-sm z-10 pointer-events-none"
            >
              <div className="mt-2 mx-1.5 h-0.5 rounded bg-zinc-400/60" />
              <div className="mt-1.5 mx-1.5 h-0.5 rounded bg-zinc-400/45" />
              <div className="mt-1.5 mx-1.5 h-0.5 w-2/3 rounded bg-zinc-400/35" />
            </motion.div>
          ))}
        </div>

        {/* Percentage Readout & Compact Progress Bar Below */}
        <div className="flex flex-col items-center gap-1.5 min-w-[200px]">
          <span className="font-mono-num text-xl font-bold tracking-tight text-white">
            {clampedPercent}%
          </span>

          <div className="w-44 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#E86F3A] to-amber-300 transition-[width] duration-150 ease-out"
              style={{ width: `${clampedPercent}%` }}
            />
          </div>

          <p className="text-[11px] font-mono-num text-zinc-300">
            {statusLabel
              ? statusLabel
              : totalPages > 0
                ? `Compilando dados · ${currentPage}/${totalPages} págs`
                : "Abrindo arquivo PDF..."}
          </p>

          {fileName && (
            <p className="text-[10px] text-zinc-500 max-w-[240px] truncate">
              {fileName}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

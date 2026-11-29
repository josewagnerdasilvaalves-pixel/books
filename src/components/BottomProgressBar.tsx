import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  X,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ReadingMode } from "../types/reader";
import {
  renderPageToDataUrl,
  type CompiledPageAsset,
} from "../services/pdfService";

interface BottomProgressBarProps {
  visible: boolean;
  pinned: boolean;
  currentPage: number;
  totalPages: number;
  readingMode: ReadingMode;
  pdfDoc: PDFDocumentProxy | null;
  precompiledPages?: Record<number, CompiledPageAsset>;
  onSelectPage: (page: number) => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  guidedActive: boolean;
  guidedStepIndex: number;
  guidedTotalSteps: number;
}

export const BottomProgressBar: React.FC<BottomProgressBarProps> = ({
  visible,
  pinned,
  currentPage,
  totalPages,
  readingMode,
  pdfDoc,
  precompiledPages,
  onSelectPage,
  onPrevPage,
  onNextPage,
  guidedActive,
  guidedStepIndex,
  guidedTotalSteps,
}) => {
  const [jumpInput, setJumpInput] = useState(String(currentPage));
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});

  const isManga = readingMode === "manga";
  const isShown = visible || pinned || showThumbnails;

  useEffect(() => {
    setJumpInput(String(currentPage));
  }, [currentPage]);

  // Lazily render thumbnails around current page when drawer opens
  useEffect(() => {
    if (!showThumbnails || !pdfDoc) return;
    let cancelled = false;

    const pagesToLoad: number[] = [];
    const windowRadius = 8;
    const start = Math.max(1, currentPage - windowRadius);
    const end = Math.min(totalPages, currentPage + windowRadius);
    for (let p = start; p <= end; p++) {
      if (!precompiledPages?.[p] && !thumbs[p]) pagesToLoad.push(p);
    }

    if (pagesToLoad.length === 0) return;

    (async () => {
      for (const p of pagesToLoad) {
        if (cancelled) break;
        try {
          const rendered = await renderPageToDataUrl(pdfDoc, p, {
            targetWidth: 160,
            quality: 0.72,
          });
          if (!cancelled) {
            setThumbs((prev) => ({ ...prev, [p]: rendered.dataUrl }));
          }
        } catch {
          // ignore individual thumbnail errors
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showThumbnails, pdfDoc, currentPage, totalPages, thumbs]);

  // Reset cached thumbnails when PDF changes
  useEffect(() => {
    setThumbs({});
  }, [pdfDoc]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpInput, 10);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(1, Math.min(totalPages, num));
      onSelectPage(clamped);
      setJumpInput(String(clamped));
    }
  };

  // In Manga mode, slider progresses from right to left visually
  const sliderValue = isManga ? totalPages - currentPage + 1 : currentPage;

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-40 transition-transform duration-300 ease-out ${
        isShown ? "translate-y-0" : "translate-y-full pointer-events-none"
      }`}
    >
      {/* Collapsible Thumbnail Strip */}
      {showThumbnails && (
        <div className="bg-[#0C0C0F]/95 backdrop-blur-md border-t border-white/10 px-4 py-3">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-medium text-zinc-300">
                Navegação rápida por página
              </span>
              <button
                type="button"
                onClick={() => setShowThumbnails(false)}
                aria-label="Fechar miniaturas"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`flex items-center gap-3 overflow-x-auto pb-1.5 ${
                isManga ? "flex-row-reverse" : ""
              }`}
            >
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                (pageNum) => {
                  const isActive = pageNum === currentPage;
                  const thumbUrl = precompiledPages?.[pageNum]?.url ?? thumbs[pageNum];
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => {
                        onSelectPage(pageNum);
                        setShowThumbnails(false);
                      }}
                      className={`shrink-0 flex flex-col items-center gap-1.5 p-1 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? "border-[#E86F3A] bg-[#E86F3A]/15"
                          : "border-white/10 bg-white/4 hover:border-white/25"
                      }`}
                    >
                      <div className="w-16 h-22 rounded-lg overflow-hidden bg-zinc-900 flex items-center justify-center">
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={`Página ${pageNum}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-mono-num text-zinc-500">
                            {pageNum}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-mono-num ${
                          isActive ? "text-[#E86F3A] font-semibold" : "text-zinc-400"
                        }`}
                      >
                        {pageNum}
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Scrubber Bar */}
      <div className="bg-[#0C0C0F]/92 backdrop-blur-md border-t border-white/10 px-3 sm:px-5 h-13 flex items-center justify-between gap-3">
        <div className="max-w-5xl w-full mx-auto flex items-center gap-3">
          {/* Left Arrow (Next in Manga, Prev in Comic/Book) */}
          <button
            type="button"
            onClick={isManga ? onNextPage : onPrevPage}
            disabled={isManga ? currentPage >= totalPages : currentPage <= 1}
            aria-label={isManga ? "Próxima página" : "Página anterior"}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/8 disabled:opacity-30 cursor-pointer disabled:cursor-default shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Progress Scrubber */}
          <div className="flex-1 flex items-center gap-3 min-w-0">
            <input
              type="range"
              min={1}
              max={Math.max(1, totalPages)}
              value={sliderValue}
              onChange={(e) => {
                const raw = parseInt(e.target.value, 10);
                const target = isManga ? totalPages - raw + 1 : raw;
                onSelectPage(Math.max(1, Math.min(totalPages, target)));
              }}
              aria-label="Progresso de leitura"
              className="w-full h-1.5 rounded-full accent-[#E86F3A] bg-white/15 cursor-pointer"
            />
          </div>

          {/* Right Arrow (Prev in Manga, Next in Comic/Book) */}
          <button
            type="button"
            onClick={isManga ? onPrevPage : onNextPage}
            disabled={isManga ? currentPage <= 1 : currentPage >= totalPages}
            aria-label={isManga ? "Página anterior" : "Próxima página"}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/8 disabled:opacity-30 cursor-pointer disabled:cursor-default shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Page Jump Form & Guided Counter */}
          <div className="flex items-center gap-2 shrink-0 text-xs text-zinc-400">
            {guidedActive && guidedTotalSteps > 0 && (
              <>
                <span className="hidden sm:inline font-mono-num text-[#F59E6C]">
                  Balão {guidedStepIndex + 1}/{guidedTotalSteps}
                </span>
                <span className="hidden sm:inline" aria-hidden="true">
                  ·
                </span>
              </>
            )}

            <form
              onSubmit={handleJumpSubmit}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                inputMode="numeric"
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                onBlur={handleJumpSubmit}
                aria-label="Ir para página"
                className="w-11 h-7 text-center rounded-md bg-white/8 border border-white/12 text-xs font-mono-num text-white focus:outline-none focus:border-[#E86F3A]"
              />
              <span className="font-mono-num text-zinc-400">
                / {totalPages}
              </span>
            </form>

            <button
              type="button"
              onClick={() => setShowThumbnails((prev) => !prev)}
              aria-expanded={showThumbnails}
              title="Miniaturas e salto rápido"
              aria-label="Miniaturas e salto rápido"
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                showThumbnails
                  ? "border-[#E86F3A]/50 bg-[#E86F3A]/15 text-[#F59E6C]"
                  : "border-white/10 bg-white/4 text-zinc-300 hover:text-white"
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

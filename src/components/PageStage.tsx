import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type {
  BookFilter,
  BookLayout,
  GuidedPanel,
  ReadingMode,
} from "../types/reader";
import {
  renderPageToCanvas,
  renderPageToDataUrl,
  type CompiledPageAsset,
} from "../services/pdfService";
import {
  buildPageImageFilterCss,
  getBlueLightMultiplyColor,
  getBlueLightSoftTintColor,
  getKindleOverlayStyle,
} from "../utils/visionFilters";
import { GuidedViewLayer } from "./GuidedViewLayer";
import { GuidedBalloonPopout } from "./GuidedBalloonPopout";

export function getSpreadPages(
  page: number,
  totalPages: number,
  spreadCoverSolo: boolean
): number[] {
  if (totalPages <= 1) return [1];
  if (spreadCoverSolo) {
    if (page === 1) return [1];
    const first = page % 2 === 0 ? page : page - 1;
    const second = first + 1;
    return second <= totalPages ? [first, second] : [first];
  } else {
    const first = page % 2 === 1 ? page : page - 1;
    const second = first + 1;
    return second <= totalPages ? [first, second] : [first];
  }
}

interface PageStageProps {
  pdfDoc: PDFDocumentProxy;
  precompiledPages: Record<number, CompiledPageAsset>;
  currentPage: number;
  totalPages: number;
  flipDirection: 1 | -1;
  readingMode: ReadingMode;
  bookFilter: BookFilter;
  blueLightFilter: number;
  pageBrightness: number;
  bookLayout: BookLayout;
  doublePage: boolean;
  spreadCoverSolo: boolean;
  zoom: number;
  guidedActive: boolean;
  isAnalyzingAI: boolean;
  guidedPanels: GuidedPanel[];
  guidedStepIndex: number;
  onAdvance: () => void;
  onRetreat: () => void;
  onCloseGuided: () => void;
  onPageTapAtPoint: (pageNumber: number, normX: number, normY: number) => void;
  onPageVisibleInContinuous: (page: number) => void;
  onCenterTap: () => void;
}

interface ContinuousPageProps {
  pdfDoc: PDFDocumentProxy;
  precompiledAsset?: CompiledPageAsset;
  pageNumber: number;
  zoom: number;
  bookFilter: BookFilter;
  blueLightFilter: number;
  pageBrightness: number;
  onBecomeVisible: (page: number) => void;
}

const ContinuousPageItem: React.FC<ContinuousPageProps> = ({
  pdfDoc,
  precompiledAsset,
  pageNumber,
  zoom,
  bookFilter,
  blueLightFilter,
  pageBrightness,
  onBecomeVisible,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(pageNumber <= 3);
  const [renderedZoom, setRenderedZoom] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            if (entry.intersectionRatio >= 0.45) {
              onBecomeVisible(pageNumber);
            }
          }
        });
      },
      { rootMargin: "450px 0px", threshold: [0.05, 0.45] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNumber, onBecomeVisible]);

  useEffect(() => {
    if (precompiledAsset) return;
    if (!isVisible || !canvasRef.current) return;
    if (renderedZoom === zoom) return;

    const controller = new AbortController();
    const baseScale = Math.min(1.8, (window.innerWidth > 900 ? 1.35 : 0.95) * zoom);

    renderPageToCanvas(
      pdfDoc,
      pageNumber,
      canvasRef.current,
      baseScale,
      controller.signal
    )
      .then(() => {
        if (!controller.signal.aborted) {
          setRenderedZoom(zoom);
        }
      })
      .catch(() => {
        // ignore cancel
      });

    return () => controller.abort();
  }, [precompiledAsset, isVisible, pdfDoc, pageNumber, zoom, renderedZoom]);

  const imageFilterCss = buildPageImageFilterCss({ bookFilter, pageBrightness });
  const kindleOverlayStyle = getKindleOverlayStyle(bookFilter);
  const blueLightMultiply = getBlueLightMultiplyColor(blueLightFilter);
  const blueLightSoftTint = getBlueLightSoftTintColor(blueLightFilter);

  return (
    <div
      ref={containerRef}
      data-page={pageNumber}
      className="flex flex-col items-center gap-2 py-3"
    >
      <div className="relative rounded-md overflow-hidden shadow-[0_14px_40px_rgba(0,0,0,0.65)] bg-zinc-900 min-h-[240px] flex items-center justify-center">
        {precompiledAsset ? (
          <img
            src={precompiledAsset.url}
            alt={`Página ${pageNumber}`}
            referrerPolicy="no-referrer"
            draggable={false}
            style={{
              width: Math.min(
                typeof window !== "undefined" ? window.innerWidth - 32 : 900,
                Math.round(820 * zoom)
              ),
              ...(imageFilterCss ? { filter: imageFilterCss } : {}),
            }}
            className="block max-w-full h-auto transition-[filter] duration-200"
          />
        ) : (
          <canvas
            ref={canvasRef}
            style={imageFilterCss ? { filter: imageFilterCss } : undefined}
            className="block max-w-full transition-[filter] duration-200"
          />
        )}
        {kindleOverlayStyle && (
          <div
            className="pointer-events-none absolute inset-0"
            style={kindleOverlayStyle}
            aria-hidden="true"
          />
        )}
        {blueLightMultiply && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: blueLightMultiply,
              mixBlendMode: "multiply",
            }}
            aria-hidden="true"
          />
        )}
        {blueLightSoftTint && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ backgroundColor: blueLightSoftTint }}
            aria-hidden="true"
          />
        )}
      </div>
      <span className="text-[11px] font-mono-num text-zinc-500">
        Página {pageNumber}
      </span>
    </div>
  );
};

interface CachedPageImg {
  url: string;
  width: number;
  height: number;
}

export const PageStage: React.FC<PageStageProps> = ({
  pdfDoc,
  precompiledPages,
  currentPage,
  totalPages,
  flipDirection,
  readingMode,
  bookFilter,
  blueLightFilter,
  pageBrightness,
  bookLayout,
  doublePage,
  spreadCoverSolo,
  zoom,
  guidedActive,
  isAnalyzingAI,
  guidedPanels,
  guidedStepIndex,
  onAdvance,
  onRetreat,
  onCloseGuided,
  onPageTapAtPoint,
  onPageVisibleInContinuous,
  onCenterTap,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({
    width: typeof window !== "undefined" ? window.innerWidth : 1200,
    height: typeof window !== "undefined" ? window.innerHeight : 800,
  });
  const [renderedPages, setRenderedPages] = useState<
    Record<number, CachedPageImg>
  >(() => precompiledPages);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [tapRipple, setTapRipple] = useState<{
    x: number;
    y: number;
    key: number;
  } | null>(null);

  const pageCacheRef = useRef<Map<number, CachedPageImg>>(new Map());
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const wasSwipeRef = useRef(false);

  const isContinuousBook = readingMode === "book" && bookLayout === "continuous";
  const isManga = readingMode === "manga";

  const imageFilterCss = useMemo(
    () => buildPageImageFilterCss({ bookFilter, pageBrightness }),
    [bookFilter, pageBrightness]
  );
  const kindleOverlayStyle = useMemo(
    () => getKindleOverlayStyle(bookFilter),
    [bookFilter]
  );
  const blueLightMultiply = useMemo(
    () => getBlueLightMultiplyColor(blueLightFilter),
    [blueLightFilter]
  );
  const blueLightSoftTint = useMemo(
    () => getBlueLightSoftTintColor(blueLightFilter),
    [blueLightFilter]
  );

  const isWideSpread =
    doublePage &&
    !isContinuousBook &&
    viewportSize.width >= 900;

  const spreadPages = useMemo(() => {
    if (!isWideSpread) return [currentPage];
    const pair = getSpreadPages(currentPage, totalPages, spreadCoverSolo);
    return isManga && pair.length === 2 ? [pair[1], pair[0]] : pair;
  }, [isWideSpread, currentPage, totalPages, spreadCoverSolo, isManga]);

  // Track viewport size for crisp camera & page-fit math
  useEffect(() => {
    const updateSize = () => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      setViewportSize({ width: rect.width, height: rect.height });
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  // Sync precompiled pages into cache immediately when a PDF finishes compiling
  useEffect(() => {
    pageCacheRef.current.clear();
    Object.entries(precompiledPages).forEach(([pageKey, asset]) => {
      pageCacheRef.current.set(Number(pageKey), {
        url: asset.url,
        width: asset.width,
        height: asset.height,
      });
    });
    setRenderedPages(precompiledPages);
    setIsRenderingPage(false);
  }, [pdfDoc, precompiledPages]);

  // Upgrade resolution on-demand only if Guided View zooms into a balloon needing extra DPI
  useEffect(() => {
    if (isContinuousBook) return;
    let cancelled = false;

    const pagesNeeded = Array.from(new Set(spreadPages));

    const loadPages = async () => {
      const missing = pagesNeeded.filter((p) => {
        const existing = pageCacheRef.current.get(p);
        if (!existing) return true;
        return guidedActive && p === currentPage && existing.width < 2000;
      });

      if (missing.length === 0) {
        const snapshot: Record<number, CachedPageImg> = {};
        pagesNeeded.forEach((p) => {
          const item = pageCacheRef.current.get(p);
          if (item) snapshot[p] = item;
        });
        setRenderedPages((prev) => ({ ...prev, ...snapshot }));
        setIsRenderingPage(false);
        return;
      }

      // Only show loading indicator if page has no precompiled image yet
      const needsBlockingRender = missing.some((p) => !pageCacheRef.current.has(p));
      if (needsBlockingRender) {
        setIsRenderingPage(true);
      }

      try {
        for (const p of missing) {
          if (cancelled) return;
          const targetWidth =
            guidedActive && p === currentPage
              ? 2400
              : isWideSpread
                ? 1250
                : 1650;
          const rendered = await renderPageToDataUrl(pdfDoc, p, {
            targetWidth,
            maxScale: guidedActive && p === currentPage ? 3.5 : 2.8,
            quality: guidedActive && p === currentPage ? 0.94 : 0.92,
          });
          if (cancelled) return;
          const entry = {
            url: rendered.dataUrl,
            width: rendered.width,
            height: rendered.height,
          };
          pageCacheRef.current.set(p, entry);
          setRenderedPages((prev) => ({ ...prev, [p]: entry }));
        }
      } finally {
        if (!cancelled) setIsRenderingPage(false);
      }
    };

    loadPages();

    return () => {
      cancelled = true;
    };
  }, [
    pdfDoc,
    spreadPages,
    currentPage,
    totalPages,
    isContinuousBook,
    isWideSpread,
    guidedActive,
  ]);

  // Keep page at its original fitted size (no page zoom/pan); compute metrics for balloon pop-out
  const layoutMetrics = useMemo(() => {
    const primaryImg = renderedPages[currentPage];
    const secondaryPage = spreadPages.find((p) => p !== currentPage);
    const secondaryImg = secondaryPage ? renderedPages[secondaryPage] : undefined;

    const imgW = primaryImg?.width ?? 800;
    const imgH = primaryImg?.height ?? 1120;

    const padX = viewportSize.width < 640 ? 16 : 56;
    const padY = viewportSize.height < 640 ? 24 : 48;

    const availW = Math.max(200, viewportSize.width - padX);
    const availH = Math.max(200, viewportSize.height - padY);

    const activePanel =
      guidedActive && guidedPanels.length > 0
        ? guidedPanels[guidedStepIndex] ?? null
        : null;

    if (isWideSpread && spreadPages.length === 2) {
      const w1 = renderedPages[spreadPages[0]]?.width ?? imgW;
      const h1 = renderedPages[spreadPages[0]]?.height ?? imgH;
      const w2 = renderedPages[spreadPages[1]]?.width ?? imgW;
      const h2 = renderedPages[spreadPages[1]]?.height ?? imgH;

      const combinedH = Math.max(h1, h2);
      const fitScale = Math.min(availW / (w1 + w2), availH / combinedH);
      const leftW = w1 * fitScale;
      const leftH = h1 * fitScale;
      const rightW = w2 * fitScale;
      const rightH = h2 * fitScale;

      const isCurrentLeft = spreadPages[0] === currentPage;
      const activePageW = isCurrentLeft ? leftW : rightW;
      const activePageH = isCurrentLeft ? leftH : rightH;
      const activePageOffsetX = isCurrentLeft ? -rightW / 2 : leftW / 2;

      return {
        isSpread: true,
        leftW,
        leftH,
        rightW,
        rightH,
        baseW: leftW + rightW,
        baseH: combinedH * fitScale,
        activePageW: activePageW * zoom,
        activePageH: activePageH * zoom,
        activePageOffsetX: activePageOffsetX * zoom,
        cameraScale: zoom,
        cameraX: 0,
        cameraY: 0,
        activePanel,
      };
    }

    const fitScale = Math.min(availW / imgW, availH / imgH);
    const baseW = imgW * fitScale;
    const baseH = imgH * fitScale;

    return {
      isSpread: false,
      leftW: baseW,
      leftH: baseH,
      rightW: secondaryImg ? secondaryImg.width * fitScale : 0,
      rightH: secondaryImg ? secondaryImg.height * fitScale : 0,
      baseW,
      baseH,
      activePageW: baseW * zoom,
      activePageH: baseH * zoom,
      activePageOffsetX: 0,
      cameraScale: zoom,
      cameraX: 0,
      cameraY: 0,
      activePanel,
    };
  }, [
    renderedPages,
    currentPage,
    spreadPages,
    isWideSpread,
    viewportSize,
    zoom,
    guidedActive,
    guidedPanels,
    guidedStepIndex,
  ]);

  /**
   * Realistic Book/Manga 3D Overlapping Page Turn
   * - LTR (Book/Comic): Spine on the LEFT. Forward flips outgoing page leftward (-95deg) revealing next page rising underneath.
   * - RTL (Manga): Spine on the RIGHT. Forward flips outgoing page rightward (+95deg) revealing next page rising underneath.
   */
  const spineSide: "left" | "right" = isManga ? "right" : "left";
  const flipSign = isManga ? 1 : -1;

  const pageFlipVariants = {
    enter: (dir: number) => {
      if (dir > 0) {
        // Incoming next page sits underneath and rises cleanly into focus
        return {
          rotateY: 0,
          x: 0,
          scale: 0.96,
          opacity: 0.55,
          zIndex: 10,
        };
      }
      // Incoming previous page sweeps back in over the spine
      return {
        rotateY: flipSign * 96,
        x: `${-flipSign * 6}%`,
        scale: 0.98,
        opacity: 0.92,
        zIndex: 30,
      };
    },
    center: {
      rotateY: 0,
      x: 0,
      scale: 1,
      opacity: 1,
      zIndex: 20,
    },
    exit: (dir: number) => {
      if (dir > 0) {
        // Outgoing page turns over the spine
        return {
          rotateY: flipSign * 98,
          x: `${-flipSign * 8}%`,
          scale: 0.97,
          opacity: 0,
          zIndex: 30,
        };
      }
      // Outgoing page recedes slightly underneath while previous page sweeps back
      return {
        rotateY: 0,
        x: 0,
        scale: 0.96,
        opacity: 0,
        zIndex: 10,
      };
    },
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    wasSwipeRef.current = false;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    const dt = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    if (Math.abs(dx) > 16 || Math.abs(dy) > 16) {
      wasSwipeRef.current = true;
      window.setTimeout(() => {
        wasSwipeRef.current = false;
      }, 360);
    }

    if (dt < 500 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        if (isManga) onRetreat();
        else onAdvance();
      } else {
        if (isManga) onAdvance();
        else onRetreat();
      }
    }
  };

  const handlePageSurfaceClick = (
    e: React.MouseEvent<HTMLElement>,
    pageNumber: number
  ) => {
    e.stopPropagation();
    if (wasSwipeRef.current) {
      wasSwipeRef.current = false;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = Math.max(
      0,
      Math.min(1000, ((e.clientX - rect.left) / rect.width) * 1000)
    );
    const normY = Math.max(
      0,
      Math.min(1000, ((e.clientY - rect.top) / rect.height) * 1000)
    );

    setTapRipple({ x: normX / 10, y: normY / 10, key: Date.now() });
    onPageTapAtPoint(pageNumber, normX, normY);
  };

  if (isContinuousBook) {
    return (
      <div
        ref={stageRef}
        onClick={onCenterTap}
        className={`w-full h-full overflow-y-auto pt-16 pb-20 px-4 flex flex-col items-center transition-colors duration-300 ${
          bookFilter === "kindle" ? "bg-[#141416]" : "bg-[#09090B]"
        }`}
      >
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
          <ContinuousPageItem
            key={pageNum}
            pdfDoc={pdfDoc}
            precompiledAsset={precompiledPages[pageNum]}
            pageNumber={pageNum}
            zoom={zoom}
            bookFilter={bookFilter}
            blueLightFilter={blueLightFilter}
            pageBrightness={pageBrightness}
            onBecomeVisible={onPageVisibleInContinuous}
          />
        ))}
      </div>
    );
  }

  const spreadKey = spreadPages.join("-");

  return (
    <div
      ref={stageRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none transition-colors duration-300 ${
        bookFilter === "kindle" ? "bg-[#141416]" : "bg-[#09090B]"
      }`}
      style={{ perspective: "2200px" }}
    >
      {/* Left Margin Navigation Zone (behind page surface so balloons near edges remain clickable) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isManga) onAdvance();
          else onRetreat();
        }}
        aria-label={isManga ? "Avançar" : "Voltar"}
        className="group hidden md:flex absolute left-0 top-14 bottom-14 w-[18%] z-10 items-center justify-start pl-4 cursor-pointer focus:outline-none"
      >
        <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm border border-white/15 flex items-center justify-center text-white">
          <ChevronLeft className="w-5 h-5" />
        </span>
      </button>

      {/* Center Backdrop Tap Zone for toggling controls */}
      <div
        onClick={onCenterTap}
        className="absolute inset-0 z-10 cursor-pointer"
        aria-hidden="true"
      />

      {/* Right Margin Navigation Zone (behind page surface so balloons near edges remain clickable) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isManga) onRetreat();
          else onAdvance();
        }}
        aria-label={isManga ? "Voltar" : "Avançar"}
        className="group hidden md:flex absolute right-0 top-14 bottom-14 w-[18%] z-10 items-center justify-end pr-4 cursor-pointer focus:outline-none"
      >
        <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 w-10 h-10 rounded-full bg-black/60 backdrop-blur-sm border border-white/15 flex items-center justify-center text-white">
          <ChevronRight className="w-5 h-5" />
        </span>
      </button>

      {/* Overlapping 3D Book/Manga Page Turn Stage */}
      <AnimatePresence mode="sync" custom={flipDirection}>
        <motion.div
          key={`spread-${spreadKey}`}
          custom={flipDirection}
          variants={pageFlipVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            duration: 0.48,
            ease: [0.22, 1, 0.36, 1],
          }}
          style={{
            transformStyle: "preserve-3d",
            transformOrigin:
              spineSide === "left" ? "left center" : "right center",
            backfaceVisibility: "hidden",
          }}
          className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center"
        >
          {layoutMetrics.isSpread && spreadPages.length === 2 ? (
            /* Double Page Spread Container */
            <motion.div
              animate={{ scale: layoutMetrics.cameraScale }}
              transition={{ type: "spring", stiffness: 200, damping: 26 }}
              className="pointer-events-auto relative flex items-center justify-center rounded-md overflow-hidden shadow-[0_28px_85px_rgba(0,0,0,0.92)] bg-zinc-950"
            >
              {/* Left Page */}
              <div
                onClick={(e) => handlePageSurfaceClick(e, spreadPages[0])}
                style={{
                  width: layoutMetrics.leftW,
                  height: layoutMetrics.leftH,
                }}
                className={`relative overflow-hidden bg-zinc-950 ${
                  readingMode === "book" ? "cursor-pointer" : "cursor-zoom-in"
                }`}
              >
                {renderedPages[spreadPages[0]] && (
                  <img
                    src={renderedPages[spreadPages[0]].url}
                    alt={`Página ${spreadPages[0]}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={imageFilterCss ? { filter: imageFilterCss } : undefined}
                    className="w-full h-full object-contain block transition-[filter] duration-200"
                  />
                )}
                {kindleOverlayStyle && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={kindleOverlayStyle}
                    aria-hidden="true"
                  />
                )}
                {blueLightMultiply && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: blueLightMultiply,
                      mixBlendMode: "multiply",
                    }}
                    aria-hidden="true"
                  />
                )}
                {blueLightSoftTint && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: blueLightSoftTint }}
                    aria-hidden="true"
                  />
                )}
                {guidedActive &&
                  layoutMetrics.activePanel &&
                  spreadPages[0] === currentPage && (
                    <GuidedViewLayer
                      panel={layoutMetrics.activePanel}
                      pageKey={`p${spreadPages[0]}`}
                    />
                  )}
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black/40 to-transparent"
                  aria-hidden="true"
                />
              </div>

              <div className="w-px self-stretch bg-black/75" aria-hidden="true" />

              {/* Right Page */}
              <div
                onClick={(e) => handlePageSurfaceClick(e, spreadPages[1])}
                style={{
                  width: layoutMetrics.rightW,
                  height: layoutMetrics.rightH,
                }}
                className={`relative overflow-hidden bg-zinc-950 ${
                  readingMode === "book" ? "cursor-pointer" : "cursor-zoom-in"
                }`}
              >
                {renderedPages[spreadPages[1]] && (
                  <img
                    src={renderedPages[spreadPages[1]].url}
                    alt={`Página ${spreadPages[1]}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    style={imageFilterCss ? { filter: imageFilterCss } : undefined}
                    className="w-full h-full object-contain block transition-[filter] duration-200"
                  />
                )}
                {kindleOverlayStyle && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={kindleOverlayStyle}
                    aria-hidden="true"
                  />
                )}
                {blueLightMultiply && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: blueLightMultiply,
                      mixBlendMode: "multiply",
                    }}
                    aria-hidden="true"
                  />
                )}
                {blueLightSoftTint && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: blueLightSoftTint }}
                    aria-hidden="true"
                  />
                )}
                {guidedActive &&
                  layoutMetrics.activePanel &&
                  spreadPages[1] === currentPage && (
                    <GuidedViewLayer
                      panel={layoutMetrics.activePanel}
                      pageKey={`p${spreadPages[1]}`}
                    />
                  )}
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-black/40 to-transparent"
                  aria-hidden="true"
                />
              </div>
            </motion.div>
          ) : (
            /* Single Page + Spring Ken Burns Guided Camera Wrapper */
            <motion.div
              onClick={(e) => handlePageSurfaceClick(e, currentPage)}
              animate={{
                x: layoutMetrics.cameraX,
                y: layoutMetrics.cameraY,
                scale: layoutMetrics.cameraScale,
              }}
              transition={{
                type: "spring",
                stiffness: 170,
                damping: 24,
                mass: 0.85,
              }}
              style={{
                width: layoutMetrics.baseW,
                height: layoutMetrics.baseH,
                willChange: "transform",
              }}
              className={`pointer-events-auto relative rounded-md overflow-hidden shadow-[0_28px_85px_rgba(0,0,0,0.92)] bg-zinc-950 ${
                readingMode === "book" && !guidedActive
                  ? "cursor-pointer"
                  : guidedActive
                    ? "cursor-pointer"
                    : "cursor-zoom-in"
              }`}
            >
              {renderedPages[currentPage] && (
                <img
                  src={renderedPages[currentPage].url}
                  alt={`Página ${currentPage}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  style={imageFilterCss ? { filter: imageFilterCss } : undefined}
                  className="w-full h-full object-contain block transition-[filter] duration-200"
                />
              )}

              {/* Kindle E-Ink Matte Paper & Anti-Blue-Light Optical Overlays */}
              {kindleOverlayStyle && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={kindleOverlayStyle}
                  aria-hidden="true"
                />
              )}
              {blueLightMultiply && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundColor: blueLightMultiply,
                    mixBlendMode: "multiply",
                  }}
                  aria-hidden="true"
                />
              )}
              {blueLightSoftTint && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundColor: blueLightSoftTint }}
                  aria-hidden="true"
                />
              )}

              {/* Subtle Paper Fold Sheen & Spine Shadow */}
              <motion.div
                initial={{ opacity: 0.45 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.48, ease: "easeOut" }}
                className={`pointer-events-none absolute inset-0 ${
                  spineSide === "left"
                    ? "bg-gradient-to-r from-black/50 via-white/10 to-black/35"
                    : "bg-gradient-to-l from-black/50 via-white/10 to-black/35"
                }`}
                aria-hidden="true"
              />

              <div
                className={`pointer-events-none absolute inset-y-0 w-10 ${
                  spineSide === "left"
                    ? "left-0 bg-gradient-to-r from-black/26 to-transparent"
                    : "right-0 bg-gradient-to-l from-black/26 to-transparent"
                }`}
                aria-hidden="true"
              />

              {/* Guided Balloon/Panel Spotlight Overlay */}
              {guidedActive && layoutMetrics.activePanel && (
                <GuidedViewLayer
                  panel={layoutMetrics.activePanel}
                  pageKey={`p${currentPage}`}
                />
              )}

              {/* Tactile Tap Ripple on Click/Touch */}
              {tapRipple && readingMode !== "book" && (
                <motion.div
                  key={tapRipple.key}
                  initial={{ scale: 0.2, opacity: 0.7 }}
                  animate={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 0.38, ease: "easeOut" }}
                  style={{
                    left: `${tapRipple.x}%`,
                    top: `${tapRipple.y}%`,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-2 border-[#E86F3A]/85 z-30"
                />
              )}
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Enlarged Pop-out Balloon Floating Over the Unchanged Original Page */}
      {guidedActive &&
        layoutMetrics.activePanel &&
        renderedPages[currentPage] && (
          <GuidedBalloonPopout
            panel={layoutMetrics.activePanel}
            pageNumber={currentPage}
            pageImageUrl={renderedPages[currentPage].url}
            imgWidth={renderedPages[currentPage].width}
            imgHeight={renderedPages[currentPage].height}
            pageWidth={layoutMetrics.activePageW}
            pageHeight={layoutMetrics.activePageH}
            pageOffsetX={layoutMetrics.activePageOffsetX}
            viewportSize={viewportSize}
            bookFilter={bookFilter}
            blueLightFilter={blueLightFilter}
            pageBrightness={pageBrightness}
            stepIndex={guidedStepIndex}
            totalSteps={guidedPanels.length}
            onAdvance={onAdvance}
            onClose={onCloseGuided}
          />
        )}

      {/* Subtle Loading Indicator when rendering heavy PDF page */}
      {isRenderingPage && !renderedPages[currentPage] && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <div className="px-4 py-2.5 rounded-xl bg-[#15151A]/90 border border-white/10 flex items-center gap-2.5 text-xs text-zinc-200">
            <Loader2 className="w-4 h-4 animate-spin text-[#E86F3A]" />
            <span>Renderizando página...</span>
          </div>
        </div>
      )}

      {/* Discreet AI Processing Pill */}
      {isAnalyzingAI && (
        <div className="fixed top-18 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#15151A]/95 backdrop-blur-md border border-[#E86F3A]/40 shadow-xl flex items-center gap-2.5 text-xs font-medium text-zinc-100">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E86F3A]" />
          <span>Analisando quadros...</span>
        </div>
      )}
    </div>
  );
};

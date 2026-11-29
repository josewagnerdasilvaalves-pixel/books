import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight, Loader2, RotateCcw } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { BookFilter, BookLayout, ReadingMode } from "../types/reader";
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
  onChangeZoom: (zoom: number) => void;
  isScreenLocked?: boolean;
  onAdvance: () => void;
  onRetreat: () => void;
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
                typeof window !== "undefined" ? window.innerWidth - 24 : 900,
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

function clampZoomValue(z: number, min = 0.7, max = 4.0): number {
  return Math.min(max, Math.max(min, Number(z.toFixed(3))));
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
  onChangeZoom,
  isScreenLocked = false,
  onAdvance,
  onRetreat,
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

  // Manual Pan & Gesture State
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isGesturing, setIsGesturing] = useState(false);

  const pageCacheRef = useRef<Map<number, CachedPageImg>>(new Map());
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const wasGestureRef = useRef(false);
  const wasMultiTouchRef = useRef(false);

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startPan: { x: number; y: number };
    startMid: { x: number; y: number };
  } | null>(null);

  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
  } | null>(null);

  const mouseDragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
  } | null>(null);

  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(
    null
  );
  const singleTapTimerRef = useRef<number | null>(null);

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
    doublePage && !isContinuousBook && viewportSize.width >= 900;

  const spreadPages = useMemo(() => {
    if (!isWideSpread) return [currentPage];
    const pair = getSpreadPages(currentPage, totalPages, spreadCoverSolo);
    return isManga && pair.length === 2 ? [pair[1], pair[0]] : pair;
  }, [isWideSpread, currentPage, totalPages, spreadCoverSolo, isManga]);

  // Track viewport size for crisp page-fit & pan clamp math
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

  // Upgrade resolution on-demand when manually zoomed deeply (> 1.45x)
  useEffect(() => {
    if (isContinuousBook) return;
    let cancelled = false;
    const needsHighDpi = zoom > 1.45;
    const pagesNeeded = Array.from(new Set(spreadPages));

    const loadPages = async () => {
      const missing = pagesNeeded.filter((p) => {
        const existing = pageCacheRef.current.get(p);
        if (!existing) return true;
        return needsHighDpi && p === currentPage && existing.width < 2000;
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

      const needsBlockingRender = missing.some(
        (p) => !pageCacheRef.current.has(p)
      );
      if (needsBlockingRender) {
        setIsRenderingPage(true);
      }

      try {
        for (const p of missing) {
          if (cancelled) return;
          const targetWidth =
            needsHighDpi && p === currentPage
              ? 2400
              : isWideSpread
                ? 1250
                : 1650;
          const rendered = await renderPageToDataUrl(pdfDoc, p, {
            targetWidth,
            maxScale: needsHighDpi && p === currentPage ? 3.5 : 2.8,
            quality: needsHighDpi && p === currentPage ? 0.94 : 0.92,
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
    zoom,
  ]);

  const layoutMetrics = useMemo(() => {
    const primaryImg = renderedPages[currentPage];
    const secondaryPage = spreadPages.find((p) => p !== currentPage);
    const secondaryImg = secondaryPage
      ? renderedPages[secondaryPage]
      : undefined;

    const imgW = primaryImg?.width ?? 800;
    const imgH = primaryImg?.height ?? 1120;

    const padX = viewportSize.width < 640 ? 12 : 56;
    const padY = viewportSize.height < 640 ? 20 : 48;

    const availW = Math.max(200, viewportSize.width - padX);
    const availH = Math.max(200, viewportSize.height - padY);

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

      return {
        isSpread: true,
        leftW,
        leftH,
        rightW,
        rightH,
        baseW: leftW + rightW,
        baseH: combinedH * fitScale,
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
    };
  }, [renderedPages, currentPage, spreadPages, isWideSpread, viewportSize]);

  const clampPan = useCallback(
    (px: number, py: number, targetZoom: number) => {
      if (targetZoom <= 1.02) return { x: 0, y: 0 };
      const maxPanX = Math.max(
        0,
        (layoutMetrics.baseW * targetZoom - viewportSize.width * 0.88) / 2
      );
      const maxPanY = Math.max(
        0,
        (layoutMetrics.baseH * targetZoom - viewportSize.height * 0.88) / 2
      );
      return {
        x: Math.max(-maxPanX, Math.min(maxPanX, px)),
        y: Math.max(-maxPanY, Math.min(maxPanY, py)),
      };
    },
    [layoutMetrics.baseW, layoutMetrics.baseH, viewportSize.width, viewportSize.height]
  );

  // Reset pan when page changes or zoom returns to 1x
  useEffect(() => {
    setPan({ x: 0, y: 0 });
  }, [currentPage]);

  useEffect(() => {
    if (zoom <= 1.02) {
      setPan({ x: 0, y: 0 });
    } else {
      setPan((prev) => clampPan(prev.x, prev.y, zoom));
    }
  }, [zoom, clampPan]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  /**
   * Realistic Book/Manga 3D Overlapping Page Turn
   */
  const spineSide: "left" | "right" = isManga ? "right" : "left";
  const flipSign = isManga ? 1 : -1;

  const pageFlipVariants = {
    enter: (dir: number) => {
      if (dir > 0) {
        return {
          rotateY: 0,
          x: 0,
          scale: 0.96,
          opacity: 0.55,
          zIndex: 10,
        };
      }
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
        return {
          rotateY: flipSign * 98,
          x: `${-flipSign * 8}%`,
          scale: 0.97,
          opacity: 0,
          zIndex: 30,
        };
      }
      return {
        rotateY: 0,
        x: 0,
        scale: 0.96,
        opacity: 0,
        zIndex: 10,
      };
    },
  };

  // Continuous scroll pinch-to-zoom handler
  const handleContinuousTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startZoom: zoom,
        startPan: { x: 0, y: 0 },
        startMid: {
          x: (t1.clientX + t2.clientX) / 2,
          y: (t1.clientY + t2.clientY) / 2,
        },
      };
      wasMultiTouchRef.current = true;
    }
  };

  const handleContinuousTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current?.active) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const nextZoom = clampZoomValue(
        pinchRef.current.startZoom * (dist / pinchRef.current.startDist),
        0.6,
        3.0
      );
      onChangeZoom(nextZoom);
    }
  };

  const handleContinuousTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
      if (e.touches.length === 0) {
        window.setTimeout(() => {
          wasMultiTouchRef.current = false;
        }, 250);
      }
    }
  };

  // Single/Spread Touch Start: 2-finger pinch OR 1-finger pan (when zoomed) OR swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      pinchRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startZoom: zoom,
        startPan: pan,
        startMid: {
          x: (t1.clientX + t2.clientX) / 2,
          y: (t1.clientY + t2.clientY) / 2,
        },
      };
      panDragRef.current = null;
      touchStartRef.current = null;
      wasMultiTouchRef.current = true;
      wasGestureRef.current = true;
      setIsGesturing(true);
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];

    if (zoom > 1.04) {
      panDragRef.current = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        startPan: pan,
      };
      touchStartRef.current = null;
      wasGestureRef.current = false;
      setIsGesturing(true);
      return;
    }

    wasGestureRef.current = false;
    touchStartRef.current = {
      x: t.clientX,
      y: t.clientY,
      time: Date.now(),
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    // 2-finger pinch-to-zoom anchored at midpoint
    if (e.touches.length === 2 && pinchRef.current?.active) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;

      const scaleFactor = dist / pinchRef.current.startDist;
      const nextZoom = clampZoomValue(
        pinchRef.current.startZoom * scaleFactor,
        0.75,
        4.0
      );
      const ratio = nextZoom / Math.max(0.01, pinchRef.current.startZoom);

      const stageRect = stageRef.current?.getBoundingClientRect();
      const centerX = stageRect
        ? stageRect.left + stageRect.width / 2
        : viewportSize.width / 2;
      const centerY = stageRect
        ? stageRect.top + stageRect.height / 2
        : viewportSize.height / 2;

      const relMidX = pinchRef.current.startMid.x - centerX;
      const relMidY = pinchRef.current.startMid.y - centerY;
      const deltaMidX = midX - pinchRef.current.startMid.x;
      const deltaMidY = midY - pinchRef.current.startMid.y;

      const nextPanX =
        relMidX - (relMidX - pinchRef.current.startPan.x) * ratio + deltaMidX;
      const nextPanY =
        relMidY - (relMidY - pinchRef.current.startPan.y) * ratio + deltaMidY;

      onChangeZoom(nextZoom);
      setPan(clampPan(nextPanX, nextPanY, nextZoom));
      wasGestureRef.current = true;
      return;
    }

    // 1-finger pan when zoomed in
    if (e.touches.length === 1 && panDragRef.current?.active) {
      const t = e.touches[0];
      const dx = t.clientX - panDragRef.current.startX;
      const dy = t.clientY - panDragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        wasGestureRef.current = true;
      }
      setPan(
        clampPan(
          panDragRef.current.startPan.x + dx,
          panDragRef.current.startPan.y + dy,
          zoom
        )
      );
      return;
    }

    // Track 1-finger movement when not zoomed to distinguish swipe vs tap
    if (e.touches.length === 1 && touchStartRef.current) {
      const t = e.touches[0];
      if (
        Math.abs(t.clientX - touchStartRef.current.x) > 14 ||
        Math.abs(t.clientY - touchStartRef.current.y) > 14
      ) {
        wasGestureRef.current = true;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    // Transitioning from 2 fingers down to 1 finger
    if (pinchRef.current?.active && e.touches.length === 1) {
      pinchRef.current = null;
      const t = e.touches[0];
      if (zoom > 1.04) {
        panDragRef.current = {
          active: true,
          startX: t.clientX,
          startY: t.clientY,
          startPan: pan,
        };
      }
      return;
    }

    if (e.touches.length === 0) {
      pinchRef.current = null;
      panDragRef.current = null;
      setIsGesturing(false);

      if (zoom >= 0.96 && zoom <= 1.04 && zoom !== 1) {
        onChangeZoom(1);
      }

      if (wasMultiTouchRef.current) {
        touchStartRef.current = null;
        window.setTimeout(() => {
          wasMultiTouchRef.current = false;
          wasGestureRef.current = false;
        }, 280);
        return;
      }
    }

    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    const dt = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    if (Math.abs(dx) > 16 || Math.abs(dy) > 16) {
      wasGestureRef.current = true;
      window.setTimeout(() => {
        wasGestureRef.current = false;
      }, 320);
    }

    if (
      zoom <= 1.05 &&
      dt < 500 &&
      Math.abs(dx) > 48 &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      if (dx < 0) {
        if (isManga) onRetreat();
        else onAdvance();
      } else {
        if (isManga) onAdvance();
        else onRetreat();
      }
    }
  };

  // Mouse pan & Ctrl+wheel manual zoom on desktop
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1.04 || e.button !== 0) return;
    mouseDragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startPan: pan,
    };
    setIsGesturing(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!mouseDragRef.current?.active) return;
    const dx = e.clientX - mouseDragRef.current.startX;
    const dy = e.clientY - mouseDragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      mouseDragRef.current.moved = true;
      wasGestureRef.current = true;
    }
    setPan(
      clampPan(
        mouseDragRef.current.startPan.x + dx,
        mouseDragRef.current.startPan.y + dy,
        zoom
      )
    );
  };

  const handleMouseUp = () => {
    if (mouseDragRef.current?.active) {
      const didMove = mouseDragRef.current.moved;
      mouseDragRef.current = null;
      setIsGesturing(false);
      if (didMove) {
        window.setTimeout(() => {
          wasGestureRef.current = false;
        }, 120);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = -e.deltaY * 0.0025;
      const next = clampZoomValue(zoom + delta, 0.7, 4.0);
      onChangeZoom(next);
    }
  };

  // Tap on page: double-tap toggles manual 2x zoom; single tap turns page on edges or toggles bars in center
  const handlePageSurfaceClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    if (wasGestureRef.current || wasMultiTouchRef.current) {
      wasGestureRef.current = false;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const now = Date.now();
    const lastTap = lastTapRef.current;
    const isDoubleTap =
      lastTap &&
      now - lastTap.time < 270 &&
      Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 42;

    if (isDoubleTap) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = null;

      if (zoom > 1.15) {
        onChangeZoom(1);
        setPan({ x: 0, y: 0 });
      } else {
        const targetZoom = 2.0;
        const stageRect = stageRef.current?.getBoundingClientRect();
        const cx = stageRect
          ? stageRect.left + stageRect.width / 2
          : viewportSize.width / 2;
        const cy = stageRect
          ? stageRect.top + stageRect.height / 2
          : viewportSize.height / 2;
        const offsetX = (cx - e.clientX) * 0.85;
        const offsetY = (cy - e.clientY) * 0.85;
        onChangeZoom(targetZoom);
        setPan(clampPan(offsetX, offsetY, targetZoom));
      }
      return;
    }

    lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };

    const normX = Math.max(
      0,
      Math.min(1000, ((e.clientX - rect.left) / rect.width) * 1000)
    );

    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
    }

    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      if (zoom > 1.08) {
        if (!isScreenLocked) onCenterTap();
        return;
      }
      if (normX < 250) {
        if (isManga) onAdvance();
        else onRetreat();
      } else if (normX > 750) {
        if (isManga) onRetreat();
        else onAdvance();
      } else if (!isScreenLocked) {
        onCenterTap();
      }
    }, 220);
  };

  if (isContinuousBook) {
    return (
      <div
        ref={stageRef}
        onClick={() => {
          if (wasMultiTouchRef.current || isScreenLocked) return;
          onCenterTap();
        }}
        onTouchStart={handleContinuousTouchStart}
        onTouchMove={handleContinuousTouchMove}
        onTouchEnd={handleContinuousTouchEnd}
        onTouchCancel={handleContinuousTouchEnd}
        style={{ touchAction: "pan-y" }}
        className={`w-full h-full overflow-y-auto overscroll-none pt-16 pb-20 px-3 sm:px-4 flex flex-col items-center transition-colors duration-300 ${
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
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none touch-none transition-colors duration-300 ${
        bookFilter === "kindle" ? "bg-[#141416]" : "bg-[#09090B]"
      }`}
      style={{ perspective: "2200px", touchAction: "none" }}
    >
      {/* Left Margin Navigation Zone (desktop, hidden when locked) */}
      {!isScreenLocked && zoom <= 1.05 && (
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
      )}

      {/* Center Backdrop Tap Zone (blocked when screen is locked) */}
      <div
        onClick={isScreenLocked ? undefined : onCenterTap}
        className={`absolute inset-0 z-10 ${
          isScreenLocked ? "cursor-default touch-none" : "cursor-pointer"
        }`}
        aria-hidden="true"
      />

      {/* Right Margin Navigation Zone (desktop, hidden when locked) */}
      {!isScreenLocked && zoom <= 1.05 && (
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
      )}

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
            <motion.div
              onClick={handlePageSurfaceClick}
              animate={{
                x: pan.x,
                y: pan.y,
                scale: zoom,
              }}
              transition={
                isGesturing
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 260, damping: 30 }
              }
              style={{ willChange: "transform" }}
              className={`pointer-events-auto relative flex items-center justify-center rounded-md overflow-hidden shadow-[0_28px_85px_rgba(0,0,0,0.92)] bg-zinc-950 ${
                zoom > 1.04 ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
              }`}
            >
              {/* Left Page */}
              <div
                style={{
                  width: layoutMetrics.leftW,
                  height: layoutMetrics.leftH,
                }}
                className="relative overflow-hidden bg-zinc-950"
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
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black/40 to-transparent"
                  aria-hidden="true"
                />
              </div>

              <div className="w-px self-stretch bg-black/75" aria-hidden="true" />

              {/* Right Page */}
              <div
                style={{
                  width: layoutMetrics.rightW,
                  height: layoutMetrics.rightH,
                }}
                className="relative overflow-hidden bg-zinc-950"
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
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-black/40 to-transparent"
                  aria-hidden="true"
                />
              </div>
            </motion.div>
          ) : (
            /* Single Page + Manual Pinch-Zoom & Pan Wrapper */
            <motion.div
              onClick={handlePageSurfaceClick}
              animate={{
                x: pan.x,
                y: pan.y,
                scale: zoom,
              }}
              transition={
                isGesturing
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 260, damping: 30 }
              }
              style={{
                width: layoutMetrics.baseW,
                height: layoutMetrics.baseH,
                willChange: "transform",
              }}
              className={`pointer-events-auto relative rounded-md overflow-hidden shadow-[0_28px_85px_rgba(0,0,0,0.92)] bg-zinc-950 ${
                zoom > 1.04 ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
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
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Subtle Loading Indicator when rendering heavy PDF page */}
      {isRenderingPage && !renderedPages[currentPage] && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <div className="px-4 py-2.5 rounded-xl bg-[#15151A]/90 border border-white/10 flex items-center gap-2.5 text-xs text-zinc-200">
            <Loader2 className="w-4 h-4 animate-spin text-[#E86F3A]" />
            <span>Renderizando página...</span>
          </div>
        </div>
      )}

      {/* Manual Zoom Reset Chip when Zoomed */}
      {Math.abs(zoom - 1) > 0.05 && !isScreenLocked && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChangeZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          aria-label="Resetar zoom para 100%"
          className="fixed bottom-16 left-3 sm:left-5 z-30 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/15 text-xs font-mono-num text-zinc-100 flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <span>{Math.round(zoom * 100)}%</span>
          <RotateCcw className="w-3 h-3 text-[#E86F3A]" />
        </button>
      )}
    </div>
  );
};

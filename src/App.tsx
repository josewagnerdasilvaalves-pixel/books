import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Sparkles, ChevronLeft, ChevronRight, X } from "lucide-react";
import type {
  BookFilter,
  BookLayout,
  GuidedFocusTarget,
  GuidedPanel,
  PageAnalysisResult,
  PdfBookmark,
  PdfDocumentMeta,
  ReadingMode,
  SavedReadingState,
} from "./types/reader";
import {
  buildFileId,
  loadAllBookmarks,
  loadDocumentState,
  loadRecentHistory,
  loadVisionPreferences,
  removeBookmark,
  removeHistoryItem,
  saveDocumentState,
  saveVisionPreferences,
  toggleBookmark,
} from "./services/storageService";
import {
  compileAllPdfPages,
  compiledUrlToAiBase64,
  loadPdfFromFile,
  renderPageForAI,
  revokeCompiledPages,
  type CompiledPageAsset,
} from "./services/pdfService";
import {
  analyzePageWithAI,
  getCachedPageAnalysis,
} from "./services/aiVisionService";
import {
  createCoverFromCompiledPage,
  generateStylizedCoverDataUrl,
} from "./services/coverService";
import {
  getAllCoversFromIndexedDB,
  removeCoverFromIndexedDB,
  saveCoverToIndexedDB,
} from "./services/indexedDbCache";
import { LandingDropzone } from "./components/LandingDropzone";
import { RetractableHeader } from "./components/RetractableHeader";
import { BottomProgressBar } from "./components/BottomProgressBar";
import { getSpreadPages, PageStage } from "./components/PageStage";
import { BookCompileLoader } from "./components/BookCompileLoader";
import { ShortcutsModal } from "./components/ShortcutsModal";
import {
  OfflineIndicator,
  PWAInstallBanner,
} from "./components/PWAInstallPrompt";

function buildPageAnalysisOrder(totalPages: number, focusPage: number): number[] {
  const limit = Math.min(totalPages, 36);
  const clampedFocus = Math.max(1, Math.min(totalPages, focusPage));
  const order: number[] = [clampedFocus];
  let offset = 1;
  while (order.length < limit) {
    const forward = clampedFocus + offset;
    const backward = clampedFocus - offset;
    if (forward <= totalPages) order.push(forward);
    if (order.length < limit && backward >= 1) order.push(backward);
    if (forward > totalPages && backward < 1) break;
    offset += 1;
  }
  return order;
}

function isNonRecoverableQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("403") ||
    msg.includes("503") ||
    msg.includes("quota") ||
    msg.includes("limite") ||
    msg.includes("resource_exhausted") ||
    msg.includes("chave") ||
    msg.includes("api key")
  );
}

function filterPanelsByTarget(
  panels: GuidedPanel[],
  target: GuidedFocusTarget
): GuidedPanel[] {
  if (panels.length === 0) return [];
  if (target === "quadro") {
    const frames = panels.filter(
      (p) => p.category === "quadro" || p.category === "impacto"
    );
    return frames.length > 0 ? frames : panels;
  }
  // Default: "balao" (includes balloons and high-action impact points)
  const balloons = panels.filter(
    (p) => p.category === "balao" || p.category === "impacto"
  );
  return balloons.length > 0 ? balloons : panels;
}

function findPanelAtPoint(
  panels: GuidedPanel[],
  normX: number,
  normY: number,
  maxSnapDistance = 135
): number {
  if (panels.length === 0) return -1;

  // 1. Direct hit (prefer smallest area box if nested)
  let bestHitIdx = -1;
  let bestHitArea = Infinity;
  const tol = 16;

  panels.forEach((p, idx) => {
    const [ymin, xmin, ymax, xmax] = p.box_2d;
    if (
      normX >= xmin - tol &&
      normX <= xmax + tol &&
      normY >= ymin - tol &&
      normY <= ymax + tol
    ) {
      const area = Math.max(1, (xmax - xmin) * (ymax - ymin));
      if (area < bestHitArea) {
        bestHitArea = area;
        bestHitIdx = idx;
      }
    }
  });

  if (bestHitIdx !== -1) return bestHitIdx;

  // 2. Nearest box within snap distance
  let nearestIdx = -1;
  let nearestDist = maxSnapDistance;

  panels.forEach((p, idx) => {
    const [ymin, xmin, ymax, xmax] = p.box_2d;
    const dx = Math.max(xmin - normX, 0, normX - xmax);
    const dy = Math.max(ymin - normY, 0, normY - ymax);
    const dist = Math.hypot(dx, dy);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestIdx = idx;
    }
  });

  return nearestIdx;
}

export default function App() {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [precompiledPages, setPrecompiledPages] = useState<
    Record<number, CompiledPageAsset>
  >({});
  const [docMeta, setDocMeta] = useState<PdfDocumentMeta | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [compileProgress, setCompileProgress] = useState<{
    percent: number;
    current: number;
    total: number;
    statusLabel?: string;
    fileName: string;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<SavedReadingState[]>(() =>
    loadRecentHistory()
  );
  const [coversByFileId, setCoversByFileId] = useState<Record<string, string>>(
    {}
  );
  const [bookmarks, setBookmarks] = useState<PdfBookmark[]>(() =>
    loadAllBookmarks()
  );

  // Reader settings & state
  const initialVisionPrefs = useMemo(() => loadVisionPreferences(), []);
  const [currentPage, setCurrentPage] = useState(1);
  const [flipDirection, setFlipDirection] = useState<1 | -1>(1);
  const [readingMode, setReadingMode] = useState<ReadingMode>("comic");
  const [bookFilter, setBookFilter] = useState<BookFilter>(
    initialVisionPrefs.bookFilter
  );
  const [blueLightFilter, setBlueLightFilter] = useState<number>(
    initialVisionPrefs.blueLightFilter
  );
  const [pageBrightness, setPageBrightness] = useState<number>(
    initialVisionPrefs.pageBrightness
  );
  const [bookLayout, setBookLayout] = useState<BookLayout>("single");
  const [doublePage, setDoublePage] = useState(false);
  const [spreadCoverSolo, setSpreadCoverSolo] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [guidedFocusTarget, setGuidedFocusTarget] =
    useState<GuidedFocusTarget>("balao");

  // Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Auto-hiding UI chrome
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromePinned, setChromePinned] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Keyboard shortcuts modal
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // AI Guided View state
  const [guidedActive, setGuidedActive] = useState(false);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);
  const [analysisResult, setAnalysisResult] =
    useState<PageAnalysisResult | null>(null);
  const [guidedStepIndex, setGuidedStepIndex] = useState(0);

  const filePickerRef = useRef<HTMLInputElement>(null);
  const compileAbortRef = useRef<AbortController | null>(null);
  const precompiledRef = useRef<Record<number, CompiledPageAsset>>({});
  const analysisAbortRef = useRef<AbortController | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const pendingBookmarkJumpRef = useRef<{
    fileId: string;
    pageNumber: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      compileAbortRef.current?.abort();
      revokeCompiledPages(precompiledRef.current);
    };
  }, []);

  // Load saved cover thumbnails from IndexedDB and backfill styled covers for older cached entries
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storedCovers = await getAllCoversFromIndexedDB();
      if (cancelled) return;

      const merged = { ...storedCovers };
      for (const item of recentHistory) {
        if (!merged[item.fileId]) {
          const fallbackCover = generateStylizedCoverDataUrl({
            fileName: item.fileName,
            readingMode: item.readingMode,
          });
          if (fallbackCover) {
            merged[item.fileId] = fallbackCover;
            void saveCoverToIndexedDB(item.fileId, fallbackCover);
          }
        }
      }

      if (!cancelled) {
        setCoversByFileId(merged);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [recentHistory]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3400);
  }, []);

  const scheduleHideChrome = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, 3200);
  }, []);

  const revealChrome = useCallback(() => {
    setChromeVisible(true);
    scheduleHideChrome();
  }, [scheduleHideChrome]);

  // Listen to browser fullscreen state changes
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast("Modo tela cheia não permitido pelo navegador neste frame.");
    }
  }, [showToast]);

  // Open local PDF file, compile pages AND pre-analyze panels/balloons up-front together
  const openPdfFile = useCallback(
    async (file: File) => {
      compileAbortRef.current?.abort();
      const controller = new AbortController();
      compileAbortRef.current = controller;

      const fileId = buildFileId(file.name, file.size);
      const saved = loadDocumentState(fileId);
      const targetMode: ReadingMode = saved?.readingMode ?? "comic";
      const shouldPreAnalyze = targetMode !== "book";

      setIsLoadingFile(true);
      setFileError(null);
      setCompileProgress({
        percent: 0,
        current: 0,
        total: 0,
        statusLabel: "Abrindo arquivo PDF...",
        fileName: file.name,
      });

      let loaded: PDFDocumentProxy | null = null;
      try {
        loaded = await loadPdfFromFile(file);
        if (controller.signal.aborted) {
          loaded.cleanup().catch(() => {});
          return;
        }

        const pendingBookmark = pendingBookmarkJumpRef.current;
        const bookmarkTargetPage =
          pendingBookmark && pendingBookmark.fileId === fileId
            ? Math.max(1, Math.min(loaded.numPages, pendingBookmark.pageNumber))
            : null;
        if (pendingBookmark && pendingBookmark.fileId === fileId) {
          pendingBookmarkJumpRef.current = null;
        }

        const restoredPage =
          bookmarkTargetPage ??
          (saved
            ? Math.max(1, Math.min(loaded.numPages, saved.lastPage))
            : 1);

        const compileMaxPct = shouldPreAnalyze ? 50 : 100;
        setCompileProgress({
          percent: 1,
          current: 0,
          total: loaded.numPages,
          statusLabel: `Compilando páginas · 0/${loaded.numPages}`,
          fileName: file.name,
        });

        const compiled = await compileAllPdfPages(loaded, {
          signal: controller.signal,
          onProgress: (completed, total) => {
            const percent = Math.min(
              compileMaxPct,
              Math.max(1, Math.round((completed / Math.max(1, total)) * compileMaxPct))
            );
            setCompileProgress({
              percent,
              current: completed,
              total,
              statusLabel: `Compilando páginas · ${completed}/${total}`,
              fileName: file.name,
            });
          },
        });

        if (controller.signal.aborted) {
          revokeCompiledPages(compiled);
          loaded.cleanup().catch(() => {});
          return;
        }

        // Joint AI panel & speech-balloon analysis during load so clicking balloons is instant
        if (shouldPreAnalyze && loaded.numPages > 0) {
          const analyzeOrder = buildPageAnalysisOrder(
            loaded.numPages,
            restoredPage
          );
          const aiMode: ReadingMode = targetMode === "manga" ? "manga" : "comic";
          let cursor = 0;
          let completedAi = 0;
          let haltPreAnalysis = false;

          setCompileProgress({
            percent: 50,
            current: 0,
            total: analyzeOrder.length,
            statusLabel: `Analisando quadros · 0/${analyzeOrder.length}`,
            fileName: file.name,
          });

          const aiWorker = async () => {
            while (!haltPreAnalysis && !controller.signal.aborted) {
              const idx = cursor;
              cursor += 1;
              if (idx >= analyzeOrder.length) break;

              const pageNum = analyzeOrder[idx];
              const compiledAsset = compiled[pageNum];

              try {
                const cached = await getCachedPageAnalysis({
                  fileName: file.name,
                  fileSize: file.size,
                  pageNumber: pageNum,
                  readingMode: aiMode,
                });

                if (!cached && compiledAsset && !controller.signal.aborted) {
                  await analyzePageWithAI({
                    fileName: file.name,
                    fileSize: file.size,
                    pageNumber: pageNum,
                    readingMode: aiMode,
                    getImageBase64: () =>
                      compiledUrlToAiBase64(compiledAsset.url),
                    signal: controller.signal,
                  });
                }
              } catch (aiErr) {
                if (
                  aiErr instanceof Error &&
                  aiErr.message === "ABORTED"
                ) {
                  return;
                }
                if (isNonRecoverableQuotaError(aiErr)) {
                  haltPreAnalysis = true;
                }
              }

              completedAi += 1;
              if (!controller.signal.aborted) {
                const pct = Math.min(
                  100,
                  50 + Math.round((completedAi / analyzeOrder.length) * 50)
                );
                setCompileProgress({
                  percent: pct,
                  current: completedAi,
                  total: analyzeOrder.length,
                  statusLabel: `Analisando quadros · ${completedAi}/${analyzeOrder.length}`,
                  fileName: file.name,
                });
              }
            }
          };

          const aiWorkersCount = Math.min(3, analyzeOrder.length);
          await Promise.all(
            Array.from({ length: aiWorkersCount }, () => aiWorker())
          );

          if (controller.signal.aborted) {
            revokeCompiledPages(compiled);
            loaded.cleanup().catch(() => {});
            return;
          }
        }

        revokeCompiledPages(precompiledRef.current);
        precompiledRef.current = compiled;
        setPrecompiledPages(compiled);

        // Extract and persist Page 1 cover thumbnail into IndexedDB cache
        void (async () => {
          const coverUrl = await createCoverFromCompiledPage({
            page1Url: compiled[1]?.url,
            fileName: file.name,
            readingMode: targetMode,
          });
          if (coverUrl) {
            await saveCoverToIndexedDB(fileId, coverUrl);
            setCoversByFileId((prev) => ({ ...prev, [fileId]: coverUrl }));
          }
        })();

        setPdfDoc((prev) => {
          if (prev) {
            prev.cleanup().catch(() => {});
          }
          return loaded;
        });

        setDocMeta({
          fileId,
          fileName: file.name,
          fileSize: file.size,
          totalPages: loaded.numPages,
        });

        const visionPrefs = loadVisionPreferences();
        setCurrentPage(restoredPage);
        setFlipDirection(1);
        setReadingMode(targetMode);
        setBookFilter(saved?.bookFilter ?? visionPrefs.bookFilter);
        setBlueLightFilter(saved?.blueLightFilter ?? visionPrefs.blueLightFilter);
        setPageBrightness(saved?.pageBrightness ?? visionPrefs.pageBrightness);
        setBookLayout(saved?.bookLayout ?? "single");
        setDoublePage(saved?.doublePage ?? false);
        setSpreadCoverSolo(saved?.spreadCoverSolo ?? true);
        setZoom(saved?.zoom ?? 1);
        setGuidedFocusTarget(saved?.guidedFocusTarget ?? "balao");
        setGuidedActive(false);
        setAnalysisResult(null);
        setGuidedStepIndex(0);
        revealChrome();

        if (bookmarkTargetPage !== null) {
          showToast(
            `Aberto no marcador: página ${bookmarkTargetPage} de ${loaded.numPages}`
          );
        } else if (saved && restoredPage > 1) {
          showToast(`Retomado na página ${restoredPage} de ${loaded.numPages}`);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          loaded?.cleanup().catch(() => {});
          return;
        }
        console.error(err);
        setFileError(
          "Não foi possível abrir este PDF. Verifique se o arquivo está íntegro e tente novamente."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingFile(false);
          setCompileProgress(null);
        }
      }
    },
    [revealChrome, showToast]
  );

  // Persist global visual comfort preferences across books & mangas
  useEffect(() => {
    saveVisionPreferences({
      bookFilter,
      blueLightFilter,
      pageBrightness,
    });
  }, [bookFilter, blueLightFilter, pageBrightness]);

  // Persist reading state to localStorage whenever page or settings change
  useEffect(() => {
    if (!docMeta) return;
    saveDocumentState({
      fileId: docMeta.fileId,
      fileName: docMeta.fileName,
      fileSize: docMeta.fileSize,
      totalPages: docMeta.totalPages,
      lastPage: currentPage,
      readingMode,
      bookFilter,
      blueLightFilter,
      pageBrightness,
      bookLayout,
      doublePage,
      spreadCoverSolo,
      zoom,
      guidedFocusTarget,
      updatedAt: Date.now(),
    });
    setRecentHistory(loadRecentHistory());
  }, [
    docMeta,
    currentPage,
    readingMode,
    bookFilter,
    blueLightFilter,
    pageBrightness,
    bookLayout,
    doublePage,
    spreadCoverSolo,
    zoom,
    guidedFocusTarget,
  ]);

  // Filtered panels based on user's choice ("balao" vs "quadro")
  const filteredPanels = useMemo(() => {
    if (!analysisResult) return [];
    return filterPanelsByTarget(analysisResult.panels, guidedFocusTarget);
  }, [analysisResult, guidedFocusTarget]);

  // Background prefetch of next page (currentPage + 1) into IndexedDB
  const scheduleNextPagePrefetch = useCallback(
    (activePage: number, mode: ReadingMode) => {
      if (!pdfDoc || !docMeta) return;
      const nextPage = activePage + 1;
      if (nextPage > docMeta.totalPages) return;

      prefetchAbortRef.current?.abort();
      const controller = new AbortController();
      prefetchAbortRef.current = controller;

      const effectiveMode: ReadingMode = mode === "book" ? "comic" : mode;

      // Delay slightly so current page UI settles and rapid flips do not burn extra quota
      const timerId = window.setTimeout(async () => {
        if (controller.signal.aborted) return;
        try {
          const alreadyCached = await getCachedPageAnalysis({
            fileName: docMeta.fileName,
            fileSize: docMeta.fileSize,
            pageNumber: nextPage,
            readingMode: effectiveMode,
          });
          if (alreadyCached || controller.signal.aborted) return;

          await analyzePageWithAI({
            fileName: docMeta.fileName,
            fileSize: docMeta.fileSize,
            pageNumber: nextPage,
            readingMode: effectiveMode,
            getImageBase64: () => renderPageForAI(pdfDoc, nextPage),
            signal: controller.signal,
          });
        } catch {
          // Prefetch fails silently in background
        }
      }, 1400);

      controller.signal.addEventListener("abort", () =>
        window.clearTimeout(timerId)
      );
    },
    [pdfDoc, docMeta]
  );

  // Run AI analysis on current page when Guided View is active
  const runGuidedAnalysisForPage = useCallback(
    async (
      pageNum: number,
      mode: ReadingMode,
      focusTarget: GuidedFocusTarget,
      startFromEnd = false,
      tapPoint?: { x: number; y: number }
    ) => {
      if (!docMeta || !pdfDoc) return;

      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;

      const effectiveMode: ReadingMode = mode === "book" ? "comic" : mode;
      const cached = await getCachedPageAnalysis({
        fileName: docMeta.fileName,
        fileSize: docMeta.fileSize,
        pageNumber: pageNum,
        readingMode: effectiveMode,
      });

      if (controller.signal.aborted) return;

      const resolveStartIndex = (visibleList: GuidedPanel[]): number => {
        if (tapPoint) {
          const hitIdx = findPanelAtPoint(visibleList, tapPoint.x, tapPoint.y);
          if (hitIdx !== -1) return hitIdx;
        }
        return startFromEnd ? Math.max(0, visibleList.length - 1) : 0;
      };

      if (cached) {
        if (cached.panels.length === 0) {
          showToast("Nenhum balão ou quadro distinto encontrado nesta página.");
          setGuidedActive(false);
          setAnalysisResult(null);
          return;
        }
        setAnalysisResult(cached);
        const visibleList = filterPanelsByTarget(cached.panels, focusTarget);
        const startIdx = resolveStartIndex(visibleList);
        setGuidedStepIndex(startIdx);
        scheduleNextPagePrefetch(pageNum, mode);
        return;
      }

      setIsAnalyzingAI(true);
      try {
        const precompiledAsset = precompiledRef.current[pageNum];
        const result = await analyzePageWithAI({
          fileName: docMeta.fileName,
          fileSize: docMeta.fileSize,
          pageNumber: pageNum,
          readingMode: effectiveMode,
          getImageBase64: () =>
            precompiledAsset
              ? compiledUrlToAiBase64(precompiledAsset.url)
              : renderPageForAI(pdfDoc, pageNum),
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (result.panels.length === 0) {
          showToast("Nenhum balão ou quadro distinto encontrado nesta página.");
          setGuidedActive(false);
          setAnalysisResult(null);
          return;
        }

        setAnalysisResult(result);
        const visibleList = filterPanelsByTarget(result.panels, focusTarget);
        const startIdx = resolveStartIndex(visibleList);
        setGuidedStepIndex(startIdx);
        scheduleNextPagePrefetch(pageNum, mode);
      } catch (err) {
        if (err instanceof Error && err.message === "ABORTED") return;
        const msg =
          err instanceof Error
            ? err.message
            : "Erro ao analisar a página com a IA.";
        showToast(msg);
        setGuidedActive(false);
        setAnalysisResult(null);
      } finally {
        if (!controller.signal.aborted) {
          setIsAnalyzingAI(false);
        }
      }
    },
    [docMeta, pdfDoc, showToast, scheduleNextPagePrefetch]
  );

  // Toggle Guided View button
  const handleToggleGuided = useCallback(() => {
    if (!docMeta) return;

    if (guidedActive) {
      analysisAbortRef.current?.abort();
      prefetchAbortRef.current?.abort();
      setGuidedActive(false);
      setIsAnalyzingAI(false);
      setAnalysisResult(null);
      setGuidedStepIndex(0);
      return;
    }

    if (readingMode === "book" && bookLayout === "continuous") {
      setBookLayout("single");
    }

    setGuidedActive(true);
    runGuidedAnalysisForPage(currentPage, readingMode, guidedFocusTarget);
  }, [
    docMeta,
    guidedActive,
    readingMode,
    bookLayout,
    currentPage,
    guidedFocusTarget,
    runGuidedAnalysisForPage,
  ]);

  // Switch between Balão and Quadro focus cleanly
  const handleChangeGuidedFocusTarget = useCallback(
    (target: GuidedFocusTarget) => {
      setGuidedFocusTarget(target);
      if (guidedActive && analysisResult) {
        setGuidedStepIndex(0);
      }
    },
    [guidedActive, analysisResult]
  );

  // Navigate to a specific page
  const goToPage = useCallback(
    (targetPage: number, startFromEndInGuided = false) => {
      if (!docMeta) return;
      const clamped = Math.max(1, Math.min(docMeta.totalPages, targetPage));
      if (clamped === currentPage) return;

      setFlipDirection(clamped > currentPage ? 1 : -1);
      setCurrentPage(clamped);

      if (readingMode === "book" && bookLayout === "continuous") {
        const el = document.querySelector(`[data-page="${clamped}"]`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }

      if (guidedActive) {
        setAnalysisResult(null);
        setGuidedStepIndex(0);
        runGuidedAnalysisForPage(
          clamped,
          readingMode,
          guidedFocusTarget,
          startFromEndInGuided
        );
      }
    },
    [
      docMeta,
      currentPage,
      readingMode,
      bookLayout,
      guidedActive,
      guidedFocusTarget,
      runGuidedAnalysisForPage,
    ]
  );

  // Bookmark handlers (saved in localStorage)
  const isCurrentPageBookmarked = useMemo(() => {
    if (!docMeta) return false;
    return bookmarks.some(
      (b) => b.fileId === docMeta.fileId && b.pageNumber === currentPage
    );
  }, [bookmarks, docMeta, currentPage]);

  const handleToggleBookmark = useCallback(() => {
    if (!docMeta) return;
    const res = toggleBookmark({
      fileId: docMeta.fileId,
      fileName: docMeta.fileName,
      pageNumber: currentPage,
    });
    setBookmarks(res.bookmarks);
    showToast(
      res.added
        ? `Página ${currentPage} salva nos marcadores.`
        : `Marcador da página ${currentPage} removido.`
    );
  }, [docMeta, currentPage, showToast]);

  const handleRemoveBookmark = useCallback((bookmarkId: string) => {
    setBookmarks(removeBookmark(bookmarkId));
  }, []);

  const handleJumpToBookmark = useCallback(
    (bookmark: PdfBookmark) => {
      if (docMeta && bookmark.fileId === docMeta.fileId) {
        goToPage(bookmark.pageNumber);
        showToast(`Indo para marcador · Página ${bookmark.pageNumber}`);
        return;
      }
      pendingBookmarkJumpRef.current = {
        fileId: bookmark.fileId,
        pageNumber: bookmark.pageNumber,
      };
      if (docMeta) {
        showToast(
          `Selecione "${bookmark.fileName}" para abrir na página ${bookmark.pageNumber}`
        );
        filePickerRef.current?.click();
      }
    },
    [docMeta, goToPage, showToast]
  );

  // Advance (Next Balloon/Panel -> Next Page or Next Double Spread)
  const handleAdvance = useCallback(() => {
    if (!docMeta) return;

    if (guidedActive && filteredPanels.length > 0) {
      const nextStep = guidedStepIndex + 1;
      if (nextStep < filteredPanels.length) {
        setGuidedStepIndex(nextStep);
        return;
      }
      if (currentPage < docMeta.totalPages) {
        goToPage(currentPage + 1, false);
      } else {
        showToast("Você chegou à última página.");
      }
      return;
    }

    const isWide =
      doublePage &&
      !(readingMode === "book" && bookLayout === "continuous") &&
      window.innerWidth >= 900;

    if (isWide) {
      const pair = getSpreadPages(
        currentPage,
        docMeta.totalPages,
        spreadCoverSolo
      );
      const maxInPair = Math.max(...pair);
      if (maxInPair < docMeta.totalPages) {
        goToPage(maxInPair + 1);
      }
      return;
    }

    if (currentPage < docMeta.totalPages) {
      goToPage(currentPage + 1);
    }
  }, [
    docMeta,
    guidedActive,
    filteredPanels,
    guidedStepIndex,
    currentPage,
    doublePage,
    readingMode,
    bookLayout,
    spreadCoverSolo,
    goToPage,
    showToast,
  ]);

  // Retreat (Prev Balloon/Panel -> Prev Page or Prev Double Spread)
  const handleRetreat = useCallback(() => {
    if (!docMeta) return;

    if (guidedActive && filteredPanels.length > 0) {
      const prevStep = guidedStepIndex - 1;
      if (prevStep >= 0) {
        setGuidedStepIndex(prevStep);
        return;
      }
      if (currentPage > 1) {
        goToPage(currentPage - 1, true);
      }
      return;
    }

    const isWide =
      doublePage &&
      !(readingMode === "book" && bookLayout === "continuous") &&
      window.innerWidth >= 900;

    if (isWide) {
      const pair = getSpreadPages(
        currentPage,
        docMeta.totalPages,
        spreadCoverSolo
      );
      const minInPair = Math.min(...pair);
      if (minInPair > 1) {
        goToPage(minInPair - 1);
      }
      return;
    }

    if (currentPage > 1) {
      goToPage(currentPage - 1);
    }
  }, [
    docMeta,
    guidedActive,
    filteredPanels,
    guidedStepIndex,
    currentPage,
    doublePage,
    readingMode,
    bookLayout,
    spreadCoverSolo,
    goToPage,
  ]);

  // Re-analyze if mode changes between Manga (RTL) and Comic (LTR) while Guided View is active
  const handleChangeReadingMode = useCallback(
    (newMode: ReadingMode) => {
      setReadingMode(newMode);
      if (newMode !== "book" && bookLayout === "continuous") {
        setBookLayout("single");
      }
      if (guidedActive) {
        setAnalysisResult(null);
        setGuidedStepIndex(0);
        runGuidedAnalysisForPage(currentPage, newMode, guidedFocusTarget);
      }
    },
    [
      bookLayout,
      guidedActive,
      currentPage,
      guidedFocusTarget,
      runGuidedAnalysisForPage,
    ]
  );

  // Keyboard shortcuts (respects Manga RTL vs Comic/Book LTR)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }

      if (showShortcutsModal) {
        if (e.key === "Escape") {
          e.preventDefault();
          setShowShortcutsModal(false);
        }
        return;
      }

      if (!pdfDoc || !docMeta) return;

      const isManga = readingMode === "manga";

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isManga) handleRetreat();
        else handleAdvance();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (isManga) handleAdvance();
        else handleRetreat();
      } else if (e.key === " ") {
        if (readingMode !== "book" || bookLayout === "single") {
          e.preventDefault();
          handleAdvance();
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        goToPage(1);
      } else if (e.key === "End") {
        e.preventDefault();
        goToPage(docMeta.totalPages);
      } else if (e.key === "Escape" && guidedActive) {
        e.preventDefault();
        handleToggleGuided();
      } else if (e.key.toLowerCase() === "h") {
        setChromeVisible((prev) => !prev);
      } else if (e.key.toLowerCase() === "f") {
        handleToggleFullscreen();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showShortcutsModal,
    pdfDoc,
    docMeta,
    readingMode,
    bookLayout,
    guidedActive,
    handleAdvance,
    handleRetreat,
    goToPage,
    handleToggleGuided,
    handleToggleFullscreen,
  ]);

  // Reveal chrome when mouse moves near top or bottom edges
  useEffect(() => {
    if (!pdfDoc) return;
    const onMouseMove = (e: MouseEvent) => {
      if (e.clientY < 72 || e.clientY > window.innerHeight - 72) {
        revealChrome();
      }
    };
    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [pdfDoc, revealChrome]);

  const handleExitReader = useCallback(() => {
    compileAbortRef.current?.abort();
    analysisAbortRef.current?.abort();
    prefetchAbortRef.current?.abort();
    setGuidedActive(false);
    setAnalysisResult(null);
    revokeCompiledPages(precompiledRef.current);
    precompiledRef.current = {};
    setPrecompiledPages({});
    setPdfDoc((prev) => {
      if (prev) prev.cleanup().catch(() => {});
      return null;
    });
    setDocMeta(null);
    setRecentHistory(loadRecentHistory());
    setBookmarks(loadAllBookmarks());
  }, []);

  if (!pdfDoc || !docMeta) {
    return (
      <>
        <LandingDropzone
          onFileSelected={openPdfFile}
          recentHistory={recentHistory}
          coversByFileId={coversByFileId}
          onRemoveHistory={(fileId) => {
            removeHistoryItem(fileId);
            void removeCoverFromIndexedDB(fileId);
            setCoversByFileId((prev) => {
              const next = { ...prev };
              delete next[fileId];
              return next;
            });
            setRecentHistory(loadRecentHistory());
          }}
          bookmarks={bookmarks}
          onSelectBookmark={handleJumpToBookmark}
          onRemoveBookmark={handleRemoveBookmark}
          onOpenShortcuts={() => setShowShortcutsModal(true)}
          isLoading={isLoadingFile}
          errorMessage={fileError}
        />
        {compileProgress && (
          <BookCompileLoader
            percent={compileProgress.percent}
            currentPage={compileProgress.current}
            totalPages={compileProgress.total}
            statusLabel={compileProgress.statusLabel}
            fileName={compileProgress.fileName}
          />
        )}
        <ShortcutsModal
          isOpen={showShortcutsModal}
          onClose={() => setShowShortcutsModal(false)}
        />
        <PWAInstallBanner />
        <OfflineIndicator />
      </>
    );
  }

  const activePanel =
    guidedActive && filteredPanels.length > 0
      ? filteredPanels[guidedStepIndex] ?? null
      : null;

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#09090B] text-zinc-100"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (
          file &&
          (file.type === "application/pdf" ||
            file.name.toLowerCase().endsWith(".pdf"))
        ) {
          openPdfFile(file);
        }
      }}
    >
      <RetractableHeader
        visible={chromeVisible}
        pinned={chromePinned}
        onTogglePin={() => setChromePinned((p) => !p)}
        fileName={docMeta.fileName}
        readingMode={readingMode}
        onChangeReadingMode={handleChangeReadingMode}
        bookFilter={bookFilter}
        onChangeBookFilter={setBookFilter}
        blueLightFilter={blueLightFilter}
        onChangeBlueLightFilter={setBlueLightFilter}
        pageBrightness={pageBrightness}
        onChangePageBrightness={setPageBrightness}
        bookLayout={bookLayout}
        onChangeBookLayout={(layout) => {
          setBookLayout(layout);
          if (layout === "continuous" && doublePage) {
            setDoublePage(false);
          }
        }}
        doublePage={doublePage}
        onToggleDoublePage={() => {
          setDoublePage((prev) => {
            const next = !prev;
            if (next && bookLayout === "continuous") {
              setBookLayout("single");
            }
            return next;
          });
        }}
        spreadCoverSolo={spreadCoverSolo}
        onToggleSpreadCoverSolo={() => setSpreadCoverSolo((prev) => !prev)}
        zoom={zoom}
        onChangeZoom={setZoom}
        guidedActive={guidedActive}
        isAnalyzingAI={isAnalyzingAI}
        onToggleGuided={handleToggleGuided}
        guidedFocusTarget={guidedFocusTarget}
        onChangeGuidedFocusTarget={handleChangeGuidedFocusTarget}
        currentPage={currentPage}
        currentFileId={docMeta.fileId}
        isCurrentPageBookmarked={isCurrentPageBookmarked}
        onToggleBookmark={handleToggleBookmark}
        bookmarks={bookmarks}
        onJumpToBookmark={handleJumpToBookmark}
        onRemoveBookmark={handleRemoveBookmark}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenNewFile={() => filePickerRef.current?.click()}
        onExitReader={handleExitReader}
      />

      <PageStage
        pdfDoc={pdfDoc}
        precompiledPages={precompiledPages}
        currentPage={currentPage}
        totalPages={docMeta.totalPages}
        flipDirection={flipDirection}
        readingMode={readingMode}
        bookFilter={bookFilter}
        blueLightFilter={blueLightFilter}
        pageBrightness={pageBrightness}
        bookLayout={bookLayout}
        doublePage={doublePage}
        spreadCoverSolo={spreadCoverSolo}
        zoom={zoom}
        guidedActive={guidedActive}
        isAnalyzingAI={isAnalyzingAI}
        guidedPanels={filteredPanels}
        guidedStepIndex={guidedStepIndex}
        onAdvance={handleAdvance}
        onRetreat={handleRetreat}
        onCloseGuided={() => {
          setGuidedActive(false);
        }}
        onPageTapAtPoint={(tappedPage, normX, normY) => {
          // Book mode without Guided View preserves classic center-tap chrome toggle
          if (readingMode === "book" && !guidedActive) {
            if (chromeVisible) setChromeVisible(false);
            else revealChrome();
            return;
          }

          // Already zoomed in on current page
          if (guidedActive && analysisResult && tappedPage === currentPage) {
            const idx = findPanelAtPoint(filteredPanels, normX, normY);
            if (idx !== -1 && idx !== guidedStepIndex) {
              setGuidedStepIndex(idx);
            } else if (idx === guidedStepIndex) {
              handleAdvance();
            } else {
              // Tap outside balloons zooms back out to full page
              setGuidedActive(false);
            }
            return;
          }

          // Tap directly on a balloon from full page or double-page spread
          if (tappedPage !== currentPage) {
            setCurrentPage(tappedPage);
          }
          setGuidedActive(true);
          runGuidedAnalysisForPage(
            tappedPage,
            readingMode,
            guidedFocusTarget,
            false,
            { x: normX, y: normY }
          );
        }}
        onPageVisibleInContinuous={(p) => setCurrentPage(p)}
        onCenterTap={() => {
          if (chromeVisible) {
            setChromeVisible(false);
          } else {
            revealChrome();
          }
        }}
      />

      {/* Guided View Compact Stepper HUD with Balão / Quadro switcher */}
      {guidedActive && filteredPanels.length > 0 && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-40 transition-all duration-300 ${
            chromeVisible || chromePinned ? "bottom-16" : "bottom-5"
          }`}
        >
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#131317]/94 backdrop-blur-md border border-white/14 shadow-2xl max-w-[94vw]">
            <Sparkles className="w-3.5 h-3.5 text-[#E86F3A] shrink-0" />

            {/* Balão vs Quadro Quick Switch */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/6 border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => handleChangeGuidedFocusTarget("balao")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  guidedFocusTarget === "balao"
                    ? "bg-[#E86F3A] text-zinc-950 font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Balões
              </button>
              <button
                type="button"
                onClick={() => handleChangeGuidedFocusTarget("quadro")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  guidedFocusTarget === "quadro"
                    ? "bg-[#E86F3A] text-zinc-950 font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Quadros
              </button>
            </div>

            <span className="text-xs font-mono-num text-zinc-200 whitespace-nowrap">
              {guidedStepIndex + 1}/{filteredPanels.length}
            </span>

            {activePanel?.summary && (
              <span className="hidden md:inline text-xs text-zinc-400 truncate max-w-[200px]">
                · {activePanel.summary}
              </span>
            )}

            <div className="flex items-center gap-1 ml-0.5">
              <button
                type="button"
                onClick={
                  readingMode === "manga" ? handleAdvance : handleRetreat
                }
                aria-label={
                  readingMode === "manga" ? "Próximo foco" : "Foco anterior"
                }
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/16 text-zinc-100 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={
                  readingMode === "manga" ? handleRetreat : handleAdvance
                }
                aria-label={
                  readingMode === "manga" ? "Foco anterior" : "Próximo foco"
                }
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#E86F3A] hover:bg-[#D55E2B] text-zinc-950 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleGuided}
                aria-label="Sair da leitura guiada"
                title="Sair da leitura guiada (Esc)"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomProgressBar
        visible={chromeVisible}
        pinned={chromePinned}
        currentPage={currentPage}
        totalPages={docMeta.totalPages}
        readingMode={readingMode}
        pdfDoc={pdfDoc}
        precompiledPages={precompiledPages}
        onSelectPage={(p) => goToPage(p)}
        onPrevPage={() => {
          if (doublePage && window.innerWidth >= 900) {
            const pair = getSpreadPages(currentPage, docMeta.totalPages, spreadCoverSolo);
            const minInPair = Math.min(...pair);
            if (minInPair > 1) goToPage(minInPair - 1);
          } else {
            goToPage(currentPage - 1);
          }
        }}
        onNextPage={() => {
          if (doublePage && window.innerWidth >= 900) {
            const pair = getSpreadPages(currentPage, docMeta.totalPages, spreadCoverSolo);
            const maxInPair = Math.max(...pair);
            if (maxInPair < docMeta.totalPages) goToPage(maxInPair + 1);
          } else {
            goToPage(currentPage + 1);
          }
        }}
        guidedActive={guidedActive}
        guidedStepIndex={guidedStepIndex}
        guidedTotalSteps={filteredPanels.length}
      />

      {/* Centered Book Compilation Loader when switching PDFs inside Reader */}
      {compileProgress && (
        <BookCompileLoader
          percent={compileProgress.percent}
          currentPage={compileProgress.current}
          totalPages={compileProgress.total}
          statusLabel={compileProgress.statusLabel}
          fileName={compileProgress.fileName}
        />
      )}

      {/* Toast Message */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-18 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#18181F]/95 backdrop-blur-md border border-white/15 shadow-xl text-xs font-medium text-zinc-100 max-w-xs"
        >
          {toastMessage}
        </div>
      )}

      <ShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      <OfflineIndicator />

      {/* Hidden File Input for Switching PDF Inside Reader */}
      <input
        ref={filePickerRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) openPdfFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

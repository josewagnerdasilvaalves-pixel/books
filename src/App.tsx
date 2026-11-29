import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { SlidersHorizontal } from "lucide-react";
import type {
  BookFilter,
  BookLayout,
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
  loadPdfFromFile,
  revokeCompiledPages,
  type CompiledPageAsset,
} from "./services/pdfService";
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
import { ScreenLockControl } from "./components/ScreenLockControl";
import { MobileToolsDrawer } from "./components/MobileToolsDrawer";
import {
  OfflineIndicator,
  PWAInstallBanner,
} from "./components/PWAInstallPrompt";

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

  // Fullscreen & Immersive Screen Lock state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isScreenLocked, setIsScreenLocked] = useState(false);

  // Auto-hiding UI chrome & Mobile Tools Drawer
  const [chromeVisible, setChromeVisible] = useState(true);
  const [chromePinned, setChromePinned] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Keyboard shortcuts modal
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const historyGuardActiveRef = useRef(false);

  const filePickerRef = useRef<HTMLInputElement>(null);
  const compileAbortRef = useRef<AbortController | null>(null);
  const precompiledRef = useRef<Record<number, CompiledPageAsset>>({});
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
    // Do not auto-hide bars on touch/mobile devices so tools never disappear mid-tap
    const isTouchOrSmall =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches ||
        window.innerWidth < 768);
    if (isTouchOrSmall) return;

    hideTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, 3600);
  }, []);

  const revealChrome = useCallback(() => {
    setChromeVisible(true);
    scheduleHideChrome();
  }, [scheduleHideChrome]);

  // Listen to browser fullscreen state changes (standard + webkit)
  useEffect(() => {
    const onFullscreenChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, []);

  const enterFullscreen = useCallback(
    async (options?: { silentOnUnsupported?: boolean }) => {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        return true;
      }

      try {
        if (el.requestFullscreen) {
          try {
            await el.requestFullscreen({ navigationUI: "hide" });
          } catch {
            await el.requestFullscreen();
          }
          return true;
        }
        if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
          return true;
        }
      } catch {
        // Fall through to unsupported hint
      }

      if (!options?.silentOnUnsupported) {
        const isStandalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true;
        if (!isStandalone && /iphone|ipad|ipod/i.test(navigator.userAgent)) {
          showToast(
            "No iPhone, use Compartilhar → Adicionar à Tela de Início para ocultar a barra do Safari."
          );
        } else {
          showToast("Tela cheia não permitida pelo navegador neste frame.");
        }
      }
      return false;
    },
    [showToast]
  );

  const exitFullscreenSafe = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const nav = navigator as Navigator & {
      keyboard?: { unlock?: () => void };
    };
    try {
      nav.keyboard?.unlock?.();
    } catch {
      // ignore
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
      await enterFullscreen();
    } else {
      await exitFullscreenSafe();
    }
  }, [enterFullscreen, exitFullscreenSafe]);

  const lockScreen = useCallback(async () => {
    setIsScreenLocked(true);
    setChromeVisible(false);
    setChromePinned(false);
    setShowMobileTools(false);
    setShowShortcutsModal(false);

    const enteredFs = await enterFullscreen({ silentOnUnsupported: true });

    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: "screen") => Promise<{ release: () => Promise<void> }>;
      };
      keyboard?: {
        lock?: (keys?: string[]) => Promise<void>;
      };
    };

    try {
      if (!wakeLockRef.current && nav.wakeLock?.request) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // Wake Lock not supported or denied
    }

    try {
      if (enteredFs && nav.keyboard?.lock) {
        await nav.keyboard.lock(["Escape"]);
      }
    } catch {
      // Keyboard Lock optional
    }

    if (!historyGuardActiveRef.current) {
      historyGuardActiveRef.current = true;
      try {
        window.history.pushState({ komaScreenLock: true }, "");
      } catch {
        // ignore history error
      }
    }

    showToast(
      "Tela bloqueada e imersão ativa. Toque 2x ou segure o cadeado para desbloquear."
    );
  }, [enterFullscreen, showToast]);

  const unlockScreen = useCallback(() => {
    setIsScreenLocked(false);

    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }

    const nav = navigator as Navigator & {
      keyboard?: { unlock?: () => void };
    };
    try {
      nav.keyboard?.unlock?.();
    } catch {
      // ignore
    }

    if (historyGuardActiveRef.current) {
      historyGuardActiveRef.current = false;
      if (
        (window.history.state as { komaScreenLock?: boolean } | null)
          ?.komaScreenLock
      ) {
        window.history.back();
      }
    }

    revealChrome();
    showToast("Tela desbloqueada.");
  }, [revealChrome, showToast]);

  const handleToggleScreenLock = useCallback(() => {
    if (isScreenLocked) {
      unlockScreen();
    } else {
      void lockScreen();
    }
  }, [isScreenLocked, lockScreen, unlockScreen]);

  // Prevent accidental page exit, browser back gesture, or reload while screen is locked
  useEffect(() => {
    if (!isScreenLocked) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const handlePopState = () => {
      if (historyGuardActiveRef.current) {
        try {
          window.history.pushState({ komaScreenLock: true }, "");
        } catch {
          // ignore
        }
        showToast("Tela bloqueada — toque 2x no cadeado para liberar a saída.");
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isScreenLocked, showToast]);

  // Open local PDF file and compile pages locally (100% offline, no AI calls)
  const openPdfFile = useCallback(
    async (file: File) => {
      compileAbortRef.current?.abort();
      const controller = new AbortController();
      compileAbortRef.current = controller;

      const fileId = buildFileId(file.name, file.size);
      const saved = loadDocumentState(fileId);
      const targetMode: ReadingMode = saved?.readingMode ?? "comic";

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
              100,
              Math.max(1, Math.round((completed / Math.max(1, total)) * 100))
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
      guidedFocusTarget: "balao",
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
  ]);

  // Navigate to a specific page
  const goToPage = useCallback(
    (targetPage: number) => {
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
    },
    [docMeta, currentPage, readingMode, bookLayout]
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

  // Advance (Next Page or Next Double Spread)
  const handleAdvance = useCallback(() => {
    if (!docMeta) return;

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
    currentPage,
    doublePage,
    readingMode,
    bookLayout,
    spreadCoverSolo,
    goToPage,
  ]);

  // Retreat (Prev Page or Prev Double Spread)
  const handleRetreat = useCallback(() => {
    if (!docMeta) return;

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
    currentPage,
    doublePage,
    readingMode,
    bookLayout,
    spreadCoverSolo,
    goToPage,
  ]);

  const handleChangeReadingMode = useCallback(
    (newMode: ReadingMode) => {
      setReadingMode(newMode);
      if (newMode !== "book" && bookLayout === "continuous") {
        setBookLayout("single");
      }
    },
    [bookLayout]
  );

  // Keyboard shortcuts (respects Manga RTL vs Comic/Book LTR + Manual Zoom)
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

      if (e.key === "?" && !isScreenLocked) {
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

      if (showMobileTools) {
        if (e.key === "Escape") {
          e.preventDefault();
          setShowMobileTools(false);
        }
        return;
      }

      if (!pdfDoc || !docMeta) {
        if (e.key.toLowerCase() === "f") {
          handleToggleFullscreen();
        }
        return;
      }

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
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))));
      } else if (e.key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(0.7, Number((z - 0.2).toFixed(2))));
      } else if (e.key === "0") {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === "Home") {
        e.preventDefault();
        goToPage(1);
      } else if (e.key === "End") {
        e.preventDefault();
        goToPage(docMeta.totalPages);
      } else if (e.key.toLowerCase() === "h" && !isScreenLocked) {
        setChromeVisible((prev) => !prev);
      } else if (e.key.toLowerCase() === "f") {
        handleToggleFullscreen();
      } else if (e.key.toLowerCase() === "l") {
        handleToggleScreenLock();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showShortcutsModal,
    showMobileTools,
    isScreenLocked,
    pdfDoc,
    docMeta,
    readingMode,
    bookLayout,
    handleAdvance,
    handleRetreat,
    goToPage,
    handleToggleFullscreen,
    handleToggleScreenLock,
  ]);

  // Reveal chrome when mouse moves near top or bottom edges (desktop only; disabled while locked)
  useEffect(() => {
    if (!pdfDoc || isScreenLocked) return;
    const onMouseMove = (e: MouseEvent) => {
      if (window.matchMedia?.("(pointer: coarse)").matches) return;
      if (e.clientY < 72 || e.clientY > window.innerHeight - 72) {
        revealChrome();
      }
    };
    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [pdfDoc, isScreenLocked, revealChrome]);

  const handleExitReader = useCallback(() => {
    if (isScreenLocked) {
      unlockScreen();
    }
    setShowMobileTools(false);
    compileAbortRef.current?.abort();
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
  }, [isScreenLocked, unlockScreen]);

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
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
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

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden overscroll-none bg-[#09090B] text-zinc-100 ${
        isScreenLocked ? "select-none" : ""
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (isScreenLocked) return;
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
        currentPage={currentPage}
        currentFileId={docMeta.fileId}
        isCurrentPageBookmarked={isCurrentPageBookmarked}
        onToggleBookmark={handleToggleBookmark}
        bookmarks={bookmarks}
        onJumpToBookmark={handleJumpToBookmark}
        onRemoveBookmark={handleRemoveBookmark}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        isScreenLocked={isScreenLocked}
        onToggleScreenLock={handleToggleScreenLock}
        onOpenMobileTools={() => setShowMobileTools(true)}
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
        onChangeZoom={setZoom}
        isScreenLocked={isScreenLocked}
        onAdvance={handleAdvance}
        onRetreat={handleRetreat}
        onPageVisibleInContinuous={(p) => setCurrentPage(p)}
        onCenterTap={() => {
          if (isScreenLocked) return;
          setChromeVisible((prev) => !prev);
        }}
      />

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
        isScreenLocked={isScreenLocked}
      />

      {/* Persistent Mobile Floating Tools Button (always reachable during reading) */}
      {!isScreenLocked && (
        <button
          type="button"
          onClick={() => setShowMobileTools(true)}
          title="Abrir ferramentas de leitura"
          aria-label="Abrir ferramentas de leitura"
          className={`md:hidden fixed right-3.5 z-40 min-h-[46px] min-w-[46px] px-3 rounded-full bg-[#15161E]/92 hover:bg-[#1E202B] backdrop-blur-md border border-[#E86F3A]/55 text-zinc-100 shadow-[0_8px_28px_rgba(0,0,0,0.65)] flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-300 ${
            chromeVisible || chromePinned ? "bottom-16" : "bottom-4"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 text-[#E86F3A]" />
          <span className="text-[11px] font-semibold">Ferramentas</span>
        </button>
      )}

      <MobileToolsDrawer
        isOpen={showMobileTools && !isScreenLocked}
        onClose={() => setShowMobileTools(false)}
        fileName={docMeta.fileName}
        currentPage={currentPage}
        totalPages={docMeta.totalPages}
        currentFileId={docMeta.fileId}
        readingMode={readingMode}
        onChangeReadingMode={handleChangeReadingMode}
        bookLayout={bookLayout}
        onChangeBookLayout={(layout) => {
          setBookLayout(layout);
          if (layout === "continuous" && doublePage) {
            setDoublePage(false);
          }
        }}
        zoom={zoom}
        onChangeZoom={setZoom}
        bookFilter={bookFilter}
        onChangeBookFilter={setBookFilter}
        blueLightFilter={blueLightFilter}
        onChangeBlueLightFilter={setBlueLightFilter}
        pageBrightness={pageBrightness}
        onChangePageBrightness={setPageBrightness}
        isCurrentPageBookmarked={isCurrentPageBookmarked}
        onToggleBookmark={handleToggleBookmark}
        bookmarks={bookmarks}
        onJumpToBookmark={handleJumpToBookmark}
        onRemoveBookmark={handleRemoveBookmark}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onLockScreen={() => void lockScreen()}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenNewFile={() => filePickerRef.current?.click()}
        onExitReader={handleExitReader}
      />

      <ScreenLockControl
        isLocked={isScreenLocked}
        onUnlock={unlockScreen}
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

import type {
  BookFilter,
  BookLayout,
  GuidedFocusTarget,
  PdfBookmark,
  ReadingMode,
  SavedReadingState,
} from "../types/reader";

const STATE_PREFIX = "koma_reader_doc_v1::";
const HISTORY_KEY = "koma_reader_history_v1";
const BOOKMARKS_KEY = "koma_reader_bookmarks_v1";
const VISION_PREFS_KEY = "koma_vision_prefs_v1";
const MAX_HISTORY = 12;
const MAX_BOOKMARKS = 120;

export interface VisionPreferences {
  bookFilter: BookFilter;
  blueLightFilter: number;
  pageBrightness: number;
}

function normalizeBookFilter(raw: unknown): BookFilter {
  if (raw === "kindle" || raw === "sepia" || raw === "night") {
    return raw;
  }
  return "none";
}

function normalizeBlueLight(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(80, Math.round(raw)));
}

function normalizePageBrightness(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 100;
  return Math.max(55, Math.min(100, Math.round(raw)));
}

export function loadVisionPreferences(): VisionPreferences {
  try {
    const raw = localStorage.getItem(VISION_PREFS_KEY);
    if (!raw) {
      return { bookFilter: "none", blueLightFilter: 0, pageBrightness: 100 };
    }
    const parsed = JSON.parse(raw) as Partial<VisionPreferences>;
    return {
      bookFilter: normalizeBookFilter(parsed.bookFilter),
      blueLightFilter: normalizeBlueLight(parsed.blueLightFilter),
      pageBrightness: normalizePageBrightness(parsed.pageBrightness),
    };
  } catch {
    return { bookFilter: "none", blueLightFilter: 0, pageBrightness: 100 };
  }
}

export function saveVisionPreferences(prefs: VisionPreferences): void {
  try {
    localStorage.setItem(
      VISION_PREFS_KEY,
      JSON.stringify({
        bookFilter: normalizeBookFilter(prefs.bookFilter),
        blueLightFilter: normalizeBlueLight(prefs.blueLightFilter),
        pageBrightness: normalizePageBrightness(prefs.pageBrightness),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function buildFileId(fileName: string, fileSize: number): string {
  return `${fileName}::${fileSize}`;
}

export function loadDocumentState(fileId: string): SavedReadingState | null {
  try {
    const raw = localStorage.getItem(STATE_PREFIX + fileId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedReadingState>;
    if (!parsed || typeof parsed.lastPage !== "number") return null;

    return {
      fileId,
      fileName: parsed.fileName ?? "Documento.pdf",
      fileSize: parsed.fileSize ?? 0,
      totalPages: parsed.totalPages ?? 1,
      lastPage: Math.max(1, parsed.lastPage),
      readingMode: (parsed.readingMode as ReadingMode) ?? "comic",
      bookFilter: normalizeBookFilter(parsed.bookFilter),
      blueLightFilter:
        parsed.blueLightFilter !== undefined
          ? normalizeBlueLight(parsed.blueLightFilter)
          : undefined,
      pageBrightness:
        parsed.pageBrightness !== undefined
          ? normalizePageBrightness(parsed.pageBrightness)
          : undefined,
      bookLayout: (parsed.bookLayout as BookLayout) ?? "single",
      doublePage: Boolean(parsed.doublePage),
      spreadCoverSolo:
        typeof parsed.spreadCoverSolo === "boolean"
          ? parsed.spreadCoverSolo
          : true,
      zoom: typeof parsed.zoom === "number" ? parsed.zoom : 1,
      immersiveEffects:
        typeof parsed.immersiveEffects === "boolean"
          ? parsed.immersiveEffects
          : true,
      guidedFocusTarget:
        (parsed.guidedFocusTarget as GuidedFocusTarget) ?? "balao",
      updatedAt: parsed.updatedAt ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveDocumentState(state: SavedReadingState): void {
  try {
    const payload: SavedReadingState = {
      ...state,
      updatedAt: Date.now(),
    };
    localStorage.setItem(STATE_PREFIX + state.fileId, JSON.stringify(payload));

    const existing = loadRecentHistory();
    const filtered = existing.filter((item) => item.fileId !== state.fileId);
    const updated = [payload, ...filtered].slice(0, MAX_HISTORY);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadRecentHistory(): SavedReadingState[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Partial<SavedReadingState> =>
          Boolean(
            item &&
              typeof item.fileId === "string" &&
              typeof item.lastPage === "number"
          )
      )
      .map((item) => ({
        fileId: item.fileId!,
        fileName: item.fileName ?? "Documento.pdf",
        fileSize: typeof item.fileSize === "number" ? item.fileSize : 0,
        totalPages: typeof item.totalPages === "number" ? item.totalPages : 1,
        lastPage: Math.max(1, item.lastPage!),
        readingMode:
          item.readingMode === "book" ||
          item.readingMode === "comic" ||
          item.readingMode === "manga"
            ? item.readingMode
            : "comic",
        bookFilter: normalizeBookFilter(item.bookFilter),
        blueLightFilter:
          item.blueLightFilter !== undefined
            ? normalizeBlueLight(item.blueLightFilter)
            : undefined,
        pageBrightness:
          item.pageBrightness !== undefined
            ? normalizePageBrightness(item.pageBrightness)
            : undefined,
        bookLayout:
          item.bookLayout === "continuous" ? "continuous" : "single",
        doublePage: Boolean(item.doublePage),
        spreadCoverSolo:
          typeof item.spreadCoverSolo === "boolean"
            ? item.spreadCoverSolo
            : true,
        zoom: typeof item.zoom === "number" ? item.zoom : 1,
        immersiveEffects:
          typeof item.immersiveEffects === "boolean"
            ? item.immersiveEffects
            : true,
        guidedFocusTarget:
          item.guidedFocusTarget === "quadro" ? "quadro" : "balao",
        updatedAt:
          typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
      }));
  } catch {
    return [];
  }
}

export function removeHistoryItem(fileId: string): void {
  try {
    localStorage.removeItem(STATE_PREFIX + fileId);
    const existing = loadRecentHistory().filter((item) => item.fileId !== fileId);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(existing));
  } catch {
    // Ignore
  }
}

export function loadAllBookmarks(): PdfBookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is Partial<PdfBookmark> =>
          Boolean(
            b &&
              typeof b.id === "string" &&
              typeof b.fileId === "string" &&
              typeof b.fileName === "string" &&
              typeof b.pageNumber === "number"
          )
      )
      .map((b) => ({
        id: b.id!,
        fileId: b.fileId!,
        fileName: b.fileName!,
        pageNumber: Math.max(1, Math.floor(b.pageNumber!)),
        label: typeof b.label === "string" ? b.label : undefined,
        createdAt: typeof b.createdAt === "number" ? b.createdAt : Date.now(),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function loadBookmarksForFile(fileId: string): PdfBookmark[] {
  return loadAllBookmarks()
    .filter((b) => b.fileId === fileId)
    .sort((a, b) => a.pageNumber - b.pageNumber);
}

export function toggleBookmark(params: {
  fileId: string;
  fileName: string;
  pageNumber: number;
  label?: string;
}): { added: boolean; bookmarks: PdfBookmark[] } {
  const page = Math.max(1, Math.floor(params.pageNumber));
  const current = loadAllBookmarks();
  const existingIdx = current.findIndex(
    (b) => b.fileId === params.fileId && b.pageNumber === page
  );

  let updated: PdfBookmark[];
  let added = false;

  if (existingIdx !== -1) {
    updated = current.filter((_, idx) => idx !== existingIdx);
  } else {
    added = true;
    const entry: PdfBookmark = {
      id: `${params.fileId}::p${page}`,
      fileId: params.fileId,
      fileName: params.fileName,
      pageNumber: page,
      label: params.label?.trim() || undefined,
      createdAt: Date.now(),
    };
    updated = [entry, ...current].slice(0, MAX_BOOKMARKS);
  }

  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }

  return { added, bookmarks: updated };
}

export function removeBookmark(bookmarkId: string): PdfBookmark[] {
  const updated = loadAllBookmarks().filter((b) => b.id !== bookmarkId);
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

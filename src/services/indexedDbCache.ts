import type { PageAnalysisResult } from "../types/reader";

const DB_NAME = "koma_ai_cache_db";
const DB_VERSION = 5;
const STORE_NAME = "page_analysis";

export interface CachedAnalysisRecord {
  key: string;
  fileName: string;
  fileSize: number;
  pageNumber: number;
  readingMode: string;
  result: PageAnalysisResult;
  updatedAt: number;
}

export function buildAnalysisCacheKey(
  fileName: string,
  fileSize: number,
  pageNumber: number,
  readingMode: string
): string {
  return `${fileName}::${fileSize}::p${pageNumber}::${readingMode}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB indisponível"));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("by_updatedAt", "updatedAt", { unique: false });
      } else if (event.oldVersion < 5 && request.transaction) {
        request.transaction.objectStore(STORE_NAME).clear();
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Falha ao abrir IndexedDB"));
  });
}

export async function getAnalysisFromIndexedDB(
  key: string
): Promise<PageAnalysisResult | null> {
  try {
    const db = await openDatabase();
    return await new Promise<PageAnalysisResult | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        const record = req.result as CachedAnalysisRecord | undefined;
        resolve(record?.result ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveAnalysisToIndexedDB(params: {
  key: string;
  fileName: string;
  fileSize: number;
  pageNumber: number;
  readingMode: string;
  result: PageAnalysisResult;
}): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: CachedAnalysisRecord = {
        key: params.key,
        fileName: params.fileName,
        fileSize: params.fileSize,
        pageNumber: params.pageNumber,
        readingMode: params.readingMode,
        result: params.result,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Gracefully ignore storage errors in restricted environments
  }
}

import type { PageAnalysisResult, ReadingMode } from "../types/reader";
import { refineBalloonPanelsFromImage } from "./balloonRefiner";
import {
  buildAnalysisCacheKey,
  getAnalysisFromIndexedDB,
  saveAnalysisToIndexedDB,
} from "./indexedDbCache";

const memoryCache = new Map<string, PageAnalysisResult>();
const inflightRequests = new Map<string, Promise<PageAnalysisResult>>();

export async function getCachedPageAnalysis(params: {
  fileName: string;
  fileSize: number;
  pageNumber: number;
  readingMode: ReadingMode;
}): Promise<PageAnalysisResult | null> {
  const key = buildAnalysisCacheKey(
    params.fileName,
    params.fileSize,
    params.pageNumber,
    params.readingMode
  );

  const inMem = memoryCache.get(key);
  if (inMem) return inMem;

  const fromDb = await getAnalysisFromIndexedDB(key);
  if (fromDb) {
    memoryCache.set(key, fromDb);
    return fromDb;
  }

  return null;
}

export async function analyzePageWithAI(params: {
  fileName: string;
  fileSize: number;
  pageNumber: number;
  readingMode: ReadingMode;
  getImageBase64: () => Promise<string>;
  signal?: AbortSignal;
}): Promise<PageAnalysisResult> {
  const { fileName, fileSize, pageNumber, readingMode, getImageBase64, signal } =
    params;
  const key = buildAnalysisCacheKey(fileName, fileSize, pageNumber, readingMode);

  // 1. Check in-memory and IndexedDB persistent cache
  const cached = await getCachedPageAnalysis({
    fileName,
    fileSize,
    pageNumber,
    readingMode,
  });
  if (cached) {
    return cached;
  }

  if (signal?.aborted) {
    throw new Error("ABORTED");
  }

  // 2. Deduplicate concurrent requests for the same page (e.g. prefetch + user click)
  const existingPromise = inflightRequests.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const runRequest = (async (): Promise<PageAnalysisResult> => {
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 45000);

    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort);

    try {
      const imageBase64 = await getImageBase64();
      if (controller.signal.aborted) {
        throw new Error(
          timedOut
            ? "A análise da página excedeu o tempo limite. Tente novamente."
            : "ABORTED"
        );
      }

      const response = await fetch("/api/analyze-page", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64,
          readingMode,
          pageNumber,
        }),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : "Falha ao analisar a página com a IA."
        );
      }

      const rawPanels = Array.isArray(data.panels) ? data.panels : [];
      const refinedPanels = await refineBalloonPanelsFromImage(
        imageBase64,
        rawPanels
      );

      const result: PageAnalysisResult = {
        panels: refinedPanels,
        effects: Array.isArray(data.effects) ? data.effects : [],
        readingMode,
        pageNumber,
      };

      memoryCache.set(key, result);
      await saveAnalysisToIndexedDB({
        key,
        fileName,
        fileSize,
        pageNumber,
        readingMode,
        result,
      });

      return result;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (timedOut && !signal?.aborted) {
          throw new Error(
            "A análise da página excedeu o tempo limite. Tente novamente."
          );
        }
        throw new Error("ABORTED");
      }
      if (err instanceof Error) {
        throw err;
      }
      throw new Error("Erro inesperado ao comunicar com o serviço de IA.");
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onExternalAbort);
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, runRequest);
  return runRequest;
}

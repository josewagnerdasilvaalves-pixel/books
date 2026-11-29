import type { IncomingMessage, ServerResponse } from "http";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const ALLOWED_MODES = new Set(["manga", "comic", "book"]);
const VALID_CATEGORIES = new Set(["balao", "quadro", "impacto"]);
const VALID_INTENSITIES = new Set(["baixa", "media", "alta"]);
const VALID_SHAPES = new Set(["oval", "cloud", "burst", "rectangle"]);
const MODEL_CANDIDATES = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
] as const;

type VercelRequest = IncomingMessage & {
  body?: unknown;
  method?: string;
};

type VercelResponse = ServerResponse & {
  status?: (code: number) => VercelResponse;
  json?: (data: unknown) => void;
};

function sendJson(res: VercelResponse, statusCode: number, data: unknown): void {
  const statusFn = res.status;
  const jsonFn = res.json;
  if (typeof statusFn === "function" && typeof jsonFn === "function") {
    statusFn.call(res, statusCode);
    jsonFn.call(res, data);
    return;
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

async function readRequestBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object") {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === "string") {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function normalizeIntensity(value: unknown): "baixa" | "media" | "alta" {
  const s = typeof value === "string" ? value.toLowerCase().trim() : "";
  if (s === "low" || s === "baixa") return "baixa";
  if (s === "high" || s === "alta") return "alta";
  if (VALID_INTENSITIES.has(s)) return s as "baixa" | "media" | "alta";
  return "media";
}

function normalizeCategory(value: unknown): "balao" | "quadro" | "impacto" {
  const s = typeof value === "string" ? value.toLowerCase().trim() : "";
  if (s === "balloon" || s === "caption" || s === "balao") return "balao";
  if (s === "impact" || s === "impacto") return "impacto";
  if (VALID_CATEGORIES.has(s)) return s as "balao" | "quadro" | "impacto";
  return "quadro";
}

function normalizeShape(
  value: unknown,
  category: "balao" | "quadro" | "impacto",
  emotion?: string
): "oval" | "cloud" | "burst" | "rectangle" {
  const s = typeof value === "string" ? value.toLowerCase().trim() : "";
  if (VALID_SHAPES.has(s)) return s as "oval" | "cloud" | "burst" | "rectangle";
  if (category === "quadro" || emotion === "narration") return "rectangle";
  if (category === "impacto" || emotion === "shout" || emotion === "impact") {
    return "burst";
  }
  return "oval";
}

function normalizeBox2d(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  let [ymin, xmin, ymax, xmax] = nums.map((n) =>
    Math.max(0, Math.min(1000, Math.round(n)))
  );
  if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
  if (xmin > xmax) [xmin, xmax] = [xmax, xmin];
  if (ymax - ymin < 4) ymax = Math.min(1000, ymin + 10);
  if (xmax - xmin < 4) xmax = Math.min(1000, xmin + 10);
  return [ymin, xmin, ymax, xmax];
}

function parseJsonResponse(rawText: string): {
  panels?: unknown[];
  effects?: unknown[];
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { panels: [], effects: [] };
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(unfenced);
  } catch {
    const firstBrace = unfenced.indexOf("{");
    const lastBrace = unfenced.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("INVALID_JSON_OUTPUT");
  }
}

function getErrorDetails(err: unknown): { status?: number; message: string } {
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    const status =
      typeof rec.status === "number"
        ? rec.status
        : typeof rec.code === "number"
          ? rec.code
          : undefined;
    const message =
      typeof rec.message === "string"
        ? rec.message
        : err instanceof Error
          ? err.message
          : String(err);
    return { status, message };
  }
  return { message: typeof err === "string" ? err : "Erro desconhecido" };
}

function isTransientServerError(status?: number, message = ""): boolean {
  if (status !== undefined && status >= 500) return true;
  return (
    message.includes("UNAVAILABLE") ||
    message.includes("DEADLINE_EXCEEDED") ||
    message.includes("503") ||
    message.includes("500")
  );
}

function isQuotaExhausted(status?: number, message = ""): boolean {
  return (
    status === 429 ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("Quota exceeded")
  );
}

function isModelNotFound(status?: number, message = ""): boolean {
  return (
    status === 404 ||
    message.includes("NOT_FOUND") ||
    message.includes("not found") ||
    message.includes("is not supported")
  );
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Método não permitido." });
    return;
  }

  try {
    const body = await readRequestBody(req);
    const rawImage =
      typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
    const readingMode =
      typeof body.readingMode === "string" && ALLOWED_MODES.has(body.readingMode)
        ? body.readingMode
        : "comic";
    const pageNumber =
      typeof body.pageNumber === "number" &&
      Number.isFinite(body.pageNumber) &&
      body.pageNumber >= 1
        ? Math.floor(body.pageNumber)
        : 1;

    if (!rawImage || rawImage.length < 100) {
      sendJson(res, 400, { error: "Imagem da página inválida ou ausente." });
      return;
    }

    let mimeType = "image/jpeg";
    let base64Data = rawImage;
    const dataUrlMatch = rawImage.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i
    );
    if (dataUrlMatch) {
      mimeType =
        dataUrlMatch[1].toLowerCase() === "image/jpg"
          ? "image/jpeg"
          : dataUrlMatch[1].toLowerCase();
      base64Data = dataUrlMatch[2].replace(/\s+/g, "");
    } else {
      base64Data = rawImage.replace(/\s+/g, "");
    }

    if (!base64Data || base64Data.length < 64) {
      sendJson(res, 400, { error: "Conteúdo da imagem inválido." });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      sendJson(res, 503, {
        error: "Chave da API Gemini não configurada no servidor.",
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const readingOrderInstructions =
      readingMode === "manga"
        ? "MODO MANGÁ JAPONÊS (DIREITA PARA ESQUERDA): Ordene rigorosamente TODOS os elementos (quadros, balões e impactos) da DIREITA para a ESQUERDA e de CIMA para BAIXO."
        : "MODO HQ OCIDENTAL / LIVRO (ESQUERDA PARA DIREITA): Ordene rigorosamente TODOS os elementos (quadros, balões e impactos) da ESQUERDA para a DIREITA e de CIMA para BAIXO.";

    const prompt = `Analise esta página ${pageNumber} de HQ, Mangá ou Livro ilustrado para navegação guiada inteligente.
${readingOrderInstructions}
Classifique cada elemento em "category": "balao", "quadro" ou "impacto".
Para "balao", confira se TODAS as palavras e toda a borda do balão cabem em "box_2d" ([ymin, xmin, ymax, xmax] de 0 a 1000) com folga de ~2% a 3%, sem cortar palavras mesmo se o balão atravessar outro quadrinho.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        panels: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              order: { type: Type.INTEGER },
              category: { type: Type.STRING },
              text: { type: Type.STRING },
              shape: { type: Type.STRING },
              intensity: { type: Type.STRING },
              box_2d: { type: Type.ARRAY, items: { type: Type.INTEGER } },
              emotion: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ["order", "category", "intensity", "box_2d"],
          },
        },
        effects: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              box_2d: { type: Type.ARRAY, items: { type: Type.INTEGER } },
              intensity: { type: Type.STRING },
              linkedPanelOrder: { type: Type.INTEGER },
              description: { type: Type.STRING },
            },
            required: ["type", "box_2d", "intensity"],
          },
        },
      },
      required: ["panels", "effects"],
    };

    const contentsPayload = {
      parts: [
        { inlineData: { mimeType, data: base64Data } },
        { text: prompt },
      ],
    };

    let responseText: string | undefined;
    let lastErr: unknown;

    for (const modelName of MODEL_CANDIDATES) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const supportsThinkingLevel =
            modelName.startsWith("gemini-3") || modelName.startsWith("gemini-4");
          const response = await ai.models.generateContent({
            model: modelName,
            contents: contentsPayload,
            config: {
              responseMimeType: "application/json",
              responseSchema,
              ...(supportsThinkingLevel
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          });
          responseText = response.text;
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          const { status, message } = getErrorDetails(err);
          if (isQuotaExhausted(status, message) || isModelNotFound(status, message)) {
            break;
          }
          if (
            status === 400 ||
            status === 401 ||
            status === 403 ||
            message.includes("API_KEY_INVALID") ||
            message.includes("PERMISSION_DENIED")
          ) {
            throw err;
          }
          if (attempt === 0 && isTransientServerError(status, message)) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          break;
        }
      }
      if (!lastErr && responseText !== undefined) break;
    }

    if (lastErr) throw lastErr;

    const parsed = parseJsonResponse(responseText ?? "{}");
    const panels = Array.isArray(parsed.panels)
      ? parsed.panels
          .map((rawPanel, idx: number) => {
            const p = (rawPanel ?? {}) as Record<string, unknown>;
            const box = normalizeBox2d(p.box_2d);
            if (!box) return null;
            const category = normalizeCategory(p.category ?? p.type);
            const emotion = typeof p.emotion === "string" ? p.emotion : "normal";
            return {
              order: typeof p.order === "number" ? p.order : idx + 1,
              category,
              shape: normalizeShape(p.shape, category, emotion),
              intensity: normalizeIntensity(p.intensity),
              box_2d: box,
              emotion,
              summary: typeof p.summary === "string" ? p.summary : undefined,
            };
          })
          .filter((p): p is NonNullable<typeof p> => p !== null)
          .sort((a, b) => a.order - b.order)
      : [];

    sendJson(res, 200, { panels, effects: [], readingMode, pageNumber });
  } catch (err) {
    const { status, message } = getErrorDetails(err);
    if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
      sendJson(res, 429, { error: "Cota da API Gemini atingida temporariamente." });
      return;
    }
    if (status === 401 || status === 403) {
      sendJson(res, 403, { error: "Chave da API Gemini inválida ou sem permissão." });
      return;
    }
    sendJson(res, 500, { error: "Não foi possível analisar a página." });
  }
}

import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const app = express();
app.use(express.json({ limit: "15mb" }));

const ALLOWED_MODES = new Set(["manga", "comic", "book"]);
const VALID_CATEGORIES = new Set(["balao", "quadro", "impacto"]);
const VALID_INTENSITIES = new Set(["baixa", "media", "alta"]);
const VALID_SHAPES = new Set(["oval", "cloud", "burst", "rectangle"]);
const MODEL_CANDIDATES = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
] as const;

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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

app.post("/api/analyze-page", async (req, res) => {
  try {
    const body = req.body ?? {};
    const rawImage = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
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
      res.status(400).json({ error: "Imagem da página inválida ou ausente." });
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
      res.status(400).json({ error: "Conteúdo da imagem inválido." });
      return;
    }

    const ai = getGeminiClient();

    const readingOrderInstructions =
      readingMode === "manga"
        ? "MODO MANGÁ JAPONÊS (DIREITA PARA ESQUERDA): Ordene rigorosamente TODOS os elementos (quadros, balões e impactos) da DIREITA para a ESQUERDA e de CIMA para BAIXO. O primeiro item deve ser o mais acima e mais à direita; dentro de uma faixa horizontal, avance da direita para a esquerda antes de descer."
        : "MODO HQ OCIDENTAL / LIVRO (ESQUERDA PARA DIREITA): Ordene rigorosamente TODOS os elementos (quadros, balões e impactos) da ESQUERDA para a DIREITA e de CIMA para BAIXO. O primeiro item deve ser o mais acima e mais à esquerda.";

    const prompt = `Analise esta página ${pageNumber} de HQ, Mangá ou Livro ilustrado para navegação guiada inteligente (por balão, por quadro e com efeitos de impacto).

${readingOrderInstructions}

TAREFA 1 — ELEMENTOS ESTRUTURADOS ("panels"):
Detecte tanto os QUADROS completos da página quanto os BALÕES de fala/narração e momentos de IMPACTO, ordenados na sequência exata de leitura.
Classifique rigorosamente cada elemento no campo "category" usando apenas um destes três valores exatos:
- "balao": balões de fala, pensamento ou caixas de narração com texto.
- "quadro": cada painel/quadro completo delimitado da página (incluindo sua cena e arte). Sempre mapeie os quadros principais da página como "quadro" para que o leitor possa alternar para o modo "Foco por Quadro".
- "impacto": onomatopeias gigantes, explosões, golpes, choques ou gritos dramáticos de ação intensa.

Para cada item em "panels":
- "order": inteiro sequencial começando em 1 na ordem exata de leitura.
- "category": "balao", "quadro" ou "impacto".
- "text": para "balao", transcreva o texto completo visível dentro do balão (isso ajuda a localizar TODAS as palavras antes de traçar as coordenadas).
- "shape": formato visual exato do elemento:
  * "oval": balões de fala redondos, ovais ou elípticos.
  * "cloud": balões de pensamento em nuvem.
  * "burst": balões pontiagudos de grito, explosão ou onomatopeia.
  * "rectangle": caixas retangulares de narração/legenda ou quadros completos ("quadro").
- "intensity": obrigatório com valor exato "baixa", "media" ou "alta" (use "media" ou "alta" quando houver ação/grito/impacto e "baixa" para leitura calma).
- "box_2d": coordenadas normalizadas [ymin, xmin, ymax, xmax] inteiras de 0 a 1000. IMPORTANTE para "balao":
  * Confira se TODAS as palavras transcritas em "text" e toda a borda completa do contorno do balão cabem dentro de [ymin, xmin, ymax, xmax] com folga de ~2% a 3% para fora da borda preta, sem cortar nenhuma letra.
  * ATENÇÃO CRÍTICA PARA BALÕES QUE ATRAVESSAM QUADROS: Muitos balões de fala ou pensamento passam por cima da linha divisória e invadem o quadrinho vizinho (ao lado, acima ou abaixo). NUNCA corte o balão na borda ou linha divisória do quadrinho! O box_2d DEVE englobar o balão INTEIRO de ponta a ponta — mesmo que para isso o recorte capture parte da arte ou fundo do outro quadrinho.
  * Não estique apenas por causa de rabichos longos vazios, mas priorize sempre 100% do corpo do balão e do texto sem cortes. Para "quadro", englobe o painel inteiro.
- "emotion": "normal", "shout", "whisper", "narration" ou "impact".
- "summary": resumo curto (máx 10 palavras) em português.

TAREFA 2 — EFEITOS VISUAIS DE AÇÃO ("effects"):
Para cenas com explosão, impacto, corte, grito ou tremor, liste também os efeitos visuais correspondentes:
- "type": "explosion", "impact", "slash", "scream" ou "tremor".
- "box_2d": [ymin, xmin, ymax, xmax] de 0 a 1000 onde o efeito acontece.
- "intensity": obrigatoriamente "baixa", "media" ou "alta".
- "linkedPanelOrder": inteiro "order" do elemento em "panels" associado a este efeito.
- "description": descrição curta do efeito em português.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        panels: {
          type: Type.ARRAY,
          description:
            "Lista ordenada de elementos classificados como balao, quadro ou impacto.",
          items: {
            type: Type.OBJECT,
            properties: {
              order: { type: Type.INTEGER },
              category: { type: Type.STRING },
              text: { type: Type.STRING },
              shape: { type: Type.STRING },
              intensity: { type: Type.STRING },
              box_2d: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
              },
              emotion: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ["order", "category", "intensity", "box_2d"],
          },
        },
        effects: {
          type: Type.ARRAY,
          description: "Efeitos visuais de impacto/ação detectados na página.",
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              box_2d: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
              },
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
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        { text: prompt },
      ],
    };

    let responseText: string | undefined;
    let lastErr: unknown;

    for (const modelName of MODEL_CANDIDATES) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: contentsPayload,
            config: {
              responseMimeType: "application/json",
              responseSchema,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          responseText = response.text;
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          const { status, message } = getErrorDetails(err);

          // Immediately fall back to next model if quota is exhausted or model unavailable
          if (isQuotaExhausted(status, message) || isModelNotFound(status, message)) {
            console.warn(
              `[/api/analyze-page] Switching from ${modelName} (${status ?? "fallback"}): ${message.slice(0, 140)}`
            );
            break;
          }

          // Do not retry client auth/bad-request errors
          if (
            status === 400 ||
            status === 401 ||
            status === 403 ||
            message.includes("API_KEY_INVALID") ||
            message.includes("PERMISSION_DENIED")
          ) {
            throw err;
          }

          // Retry transient 5xx errors once with brief backoff
          if (attempt === 0 && isTransientServerError(status, message)) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          break;
        }
      }

      if (!lastErr && responseText !== undefined) {
        break;
      }
      if (lastErr) {
        const { status, message } = getErrorDetails(lastErr);
        const canFallback =
          isModelNotFound(status, message) ||
          isQuotaExhausted(status, message) ||
          isTransientServerError(status, message);
        if (!canFallback) {
          break;
        }
      }
    }

    if (lastErr) {
      throw lastErr;
    }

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

    const effects = Array.isArray(parsed.effects)
      ? parsed.effects
          .map((rawEff) => {
            const e = (rawEff ?? {}) as Record<string, unknown>;
            const box = normalizeBox2d(e.box_2d);
            if (!box) return null;
            return {
              type: typeof e.type === "string" ? e.type : "impact",
              box_2d: box,
              intensity: normalizeIntensity(e.intensity),
              linkedPanelOrder:
                typeof e.linkedPanelOrder === "number"
                  ? e.linkedPanelOrder
                  : null,
              description:
                typeof e.description === "string" ? e.description : undefined,
            };
          })
          .filter((e): e is NonNullable<typeof e> => e !== null)
      : [];

    res.json({ panels, effects, readingMode, pageNumber });
  } catch (err) {
    const { status, message } = getErrorDetails(err);
    console.error("[/api/analyze-page] Fatal Error:", status, message);

    if (message === "GEMINI_API_KEY_MISSING") {
      res.status(503).json({
        error:
          "Chave da API Gemini não configurada no servidor (Settings > Secrets).",
      });
      return;
    }

    if (
      status === 401 ||
      status === 403 ||
      message.includes("API_KEY_INVALID") ||
      message.includes("PERMISSION_DENIED")
    ) {
      res.status(403).json({
        error:
          "Chave da API Gemini inválida ou sem permissão. Verifique em Settings > Secrets.",
      });
      return;
    }

    if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error:
          "Cota gratuita da API Gemini atingida temporariamente. Para ampliar o limite, selecione uma chave com faturamento em Settings > Secrets ou tente novamente mais tarde.",
      });
      return;
    }

    if (status === 400 || message.includes("INVALID_ARGUMENT")) {
      res.status(400).json({
        error:
          "A imagem ou requisição enviada não pôde ser processada pela IA. Tente outra página.",
      });
      return;
    }

    res.status(500).json({
      error: "Não foi possível analisar os quadros desta página. Tente novamente.",
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Koma server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();

export type ReadingMode = "book" | "comic" | "manga";

export type BookFilter = "none" | "kindle" | "sepia" | "night";

export type BookLayout = "single" | "continuous";

export type GuidedCategory = "balao" | "quadro" | "impacto";

export type GuidedFocusTarget = "balao" | "quadro";

export type BalloonEmotion =
  | "normal"
  | "shout"
  | "whisper"
  | "narration"
  | "impact";

export type BalloonShape = "oval" | "cloud" | "burst" | "rectangle";

export type EffectType =
  | "explosion"
  | "impact"
  | "slash"
  | "scream"
  | "tremor";

export type EffectIntensity = "baixa" | "media" | "alta";

export interface GuidedPanel {
  order: number;
  category: GuidedCategory;
  /** [ymin, xmin, ymax, xmax] normalized 0..1000 */
  box_2d: [number, number, number, number];
  intensity?: EffectIntensity;
  emotion?: BalloonEmotion;
  shape?: BalloonShape;
  summary?: string;
}

export interface DetectedEffect {
  type: EffectType;
  /** [ymin, xmin, ymax, xmax] normalized 0..1000 */
  box_2d: [number, number, number, number];
  intensity: EffectIntensity;
  linkedPanelOrder?: number | null;
  description?: string;
}

export interface PageAnalysisResult {
  panels: GuidedPanel[];
  effects: DetectedEffect[];
  readingMode: ReadingMode;
  pageNumber: number;
}

export interface SavedReadingState {
  fileId: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
  lastPage: number;
  readingMode: ReadingMode;
  bookFilter: BookFilter;
  blueLightFilter?: number;
  pageBrightness?: number;
  bookLayout: BookLayout;
  doublePage: boolean;
  spreadCoverSolo: boolean;
  zoom: number;
  immersiveEffects?: boolean;
  guidedFocusTarget: GuidedFocusTarget;
  updatedAt: number;
}

export interface PdfBookmark {
  id: string;
  fileId: string;
  fileName: string;
  pageNumber: number;
  label?: string;
  createdAt: number;
}

export interface PdfDocumentMeta {
  fileId: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
}

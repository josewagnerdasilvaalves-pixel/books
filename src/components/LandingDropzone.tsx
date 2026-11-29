import React, { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  FileUp,
  Flame,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import type { PdfBookmark, SavedReadingState } from "../types/reader";
import { formatBytes } from "../services/storageService";
import { generateStylizedCoverDataUrl } from "../services/coverService";
import {
  AnimatedHeroBackground,
  HERO_THEMES,
  type HeroThemeId,
} from "./AnimatedHeroBackground";
import { PWAInstallHeaderButton } from "./PWAInstallPrompt";

interface LandingDropzoneProps {
  onFileSelected: (file: File) => void;
  recentHistory: SavedReadingState[];
  coversByFileId: Record<string, string>;
  onRemoveHistory: (fileId: string) => void;
  bookmarks: PdfBookmark[];
  onSelectBookmark: (bookmark: PdfBookmark) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenShortcuts: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

const MODE_LABELS: Record<SavedReadingState["readingMode"], string> = {
  book: "Livro",
  comic: "HQ Ocidental",
  manga: "Mangá (Dir → Esq)",
};

const THEME_ORDER: HeroThemeId[] = ["cyberpunk", "manga", "fantasy"];

const THEME_ACCENTS: Record<
  HeroThemeId,
  {
    cardBorder: string;
    primaryBtn: string;
    highlightText: string;
    icon: React.ReactNode;
  }
> = {
  cyberpunk: {
    cardBorder:
      "border-cyan-500/40 shadow-[0_0_30px_rgba(6,182,212,0.2)]",
    primaryBtn:
      "bg-cyan-400 hover:bg-cyan-300 text-zinc-950 shadow-[0_0_24px_rgba(34,211,238,0.35)]",
    highlightText: "text-cyan-300",
    icon: <Zap className="w-3.5 h-3.5 text-cyan-400" />,
  },
  manga: {
    cardBorder:
      "border-zinc-200/35 shadow-[0_0_30px_rgba(255,255,255,0.14)]",
    primaryBtn:
      "bg-white hover:bg-zinc-200 text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.25)]",
    highlightText: "text-white",
    icon: <Sparkles className="w-3.5 h-3.5 text-zinc-100" />,
  },
  fantasy: {
    cardBorder:
      "border-amber-500/40 shadow-[0_0_30px_rgba(245,158,11,0.2)]",
    primaryBtn:
      "bg-amber-400 hover:bg-amber-300 text-zinc-950 shadow-[0_0_24px_rgba(251,191,36,0.35)]",
    highlightText: "text-amber-300",
    icon: <Flame className="w-3.5 h-3.5 text-amber-400" />,
  },
};

export const LandingDropzone: React.FC<LandingDropzoneProps> = ({
  onFileSelected,
  recentHistory,
  coversByFileId,
  onRemoveHistory,
  bookmarks,
  onSelectBookmark,
  onRemoveBookmark,
  isFullscreen,
  onToggleFullscreen,
  onOpenShortcuts,
  isLoading,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [heroTheme, setHeroTheme] = useState<HeroThemeId>(() => {
    try {
      const saved = localStorage.getItem("koma_hero_theme") as HeroThemeId | null;
      return saved && saved in HERO_THEMES ? saved : "cyberpunk";
    } catch {
      return "cyberpunk";
    }
  });

  const cycleTheme = () => {
    const nextIdx = (THEME_ORDER.indexOf(heroTheme) + 1) % THEME_ORDER.length;
    const next = THEME_ORDER[nextIdx];
    setHeroTheme(next);
    try {
      localStorage.setItem("koma_hero_theme", next);
    } catch {
      // ignore storage errors
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf")
    ) {
      onFileSelected(file);
    }
  };

  const accent = THEME_ACCENTS[heroTheme];

  const fallbackCovers = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of recentHistory) {
      if (!coversByFileId[item.fileId]) {
        map[item.fileId] = generateStylizedCoverDataUrl({
          fileName: item.fileName,
          readingMode: item.readingMode,
        });
      }
    }
    return map;
  }, [recentHistory, coversByFileId]);

  return (
    <div
      className="relative h-full w-full bg-transparent text-zinc-100 flex flex-col overflow-y-auto"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      {/* Dynamic GIF/Canvas Crossfade Backdrop */}
      <AnimatedHeroBackground theme={heroTheme} />

      {/* Minimal Top Bar with Logo + Discreet Background Theme Switcher */}
      <header className="relative z-20 w-full px-4 sm:px-8 pt-4 sm:pt-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span className="font-arcade text-xs sm:text-sm tracking-wider text-white drop-shadow-[0_0_12px_rgba(34,211,238,0.5)]">
            KOMA
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Discreet Corner Background Theme Toggle */}
          <button
            type="button"
            onClick={cycleTheme}
            title="Trocar tema do fundo animado"
            aria-label={`Trocar tema do fundo (${HERO_THEMES[heroTheme].label})`}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 hover:border-white/30 text-xs text-zinc-200 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {accent.icon}
            <Palette className="w-3.5 h-3.5 text-zinc-400 hidden sm:block" />
            <span className="font-mecha font-semibold tracking-wide">
              {HERO_THEMES[heroTheme].label}
            </span>
          </button>

          <PWAInstallHeaderButton />

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={
              isFullscreen
                ? "Sair da tela cheia (F)"
                : "Tela cheia para ocultar a barra do navegador (F)"
            }
            aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
            aria-pressed={isFullscreen}
            className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl backdrop-blur-md border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isFullscreen
                ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-200"
                : "bg-black/60 hover:bg-black/80 border-white/15 hover:border-white/30 text-zinc-200 hover:text-white"
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-cyan-300" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? "Sair Tela Cheia" : "Tela Cheia"}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Atalhos de teclado (?)"
            aria-label="Atalhos de teclado"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 hover:border-white/30 text-zinc-200 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className={`min-h-[40px] px-4 py-1.5 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${accent.primaryBtn}`}
          >
            Abrir PDF
          </button>
        </div>
      </header>

      {/* Centered Nerd Glassmorphism Hero Stage */}
      <main className="relative z-10 flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col items-center justify-center gap-8">
        <section
          className={`w-full rounded-2xl backdrop-blur-xl bg-[#090B12]/72 border p-6 sm:p-10 text-center flex flex-col items-center gap-6 transition-all ${accent.cardBorder}`}
        >
          <span className="font-mecha text-xs sm:text-sm uppercase tracking-[0.22em] text-zinc-300">
            Leitor Digital Local · Mangá · HQ · Livro
          </span>

          {/* Glitch / Neon Cyber Headline */}
          <h1 className="font-cyber animate-cyber-glitch text-2xl sm:text-4xl lg:text-[2.85rem] font-extrabold tracking-tight leading-tight text-balance bg-gradient-to-r from-cyan-300 via-white to-fuchsia-300 bg-clip-text text-transparent">
            MANGA // READER.EXE
          </h1>

          {/* Monospace Subtitle */}
          <p className="text-xs sm:text-sm md:text-base text-zinc-300 leading-relaxed max-w-2xl">
            Carregue seus arquivos <span className={accent.highlightText}>.pdf</span>{" "}
            direto do PC ou celular sem enviar nada para servidores. Alternância
            instantânea entre leitura oriental, quadrinhos ocidentais e livros com
            virada de página em 3D.
          </p>

          {/* Interactive Cyber Dropzone & Primary CTA */}
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`w-full rounded-xl border border-dashed p-6 sm:p-8 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group ${
              isDragging
                ? "border-cyan-400 bg-cyan-500/15 scale-[1.01]"
                : "border-white/20 bg-black/45 hover:border-cyan-400/60 hover:bg-black/60"
            }`}
          >
            <div className="w-14 h-14 rounded-xl bg-white/6 border border-white/15 group-hover:border-cyan-400/50 flex items-center justify-center transition-colors">
              <FileUp className={`w-6 h-6 ${accent.highlightText}`} />
            </div>

            <div className="space-y-1.5">
              <p className="font-mecha text-base sm:text-lg font-bold text-white">
                {isDragging
                  ? "Solte o arquivo PDF para iniciar"
                  : "Arraste e solte seu PDF aqui"}
              </p>
              <p className="text-xs text-zinc-400">
                Processamento local via PDF.js · Memória automática da última página
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              disabled={isLoading}
              className={`min-h-[46px] px-6 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${accent.primaryBtn}`}
            >
              <FileUp className="w-4 h-4" />
              <span>
                {isLoading ? "Carregando PDF..." : "Selecionar arquivo PDF"}
              </span>
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="w-full p-3.5 rounded-xl bg-red-950/70 border border-red-500/40 text-xs sm:text-sm text-red-200"
            >
              {errorMessage}
            </div>
          )}

          {/* 3-Format Comic/Manga Specs Strip */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/10 text-left">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BookOpen className={`w-3.5 h-3.5 ${accent.highlightText}`} />
                <span className="font-comic text-lg tracking-wider text-white">
                  Mangá (Dir → Esq)
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Leitura oriental com paginação dupla e capa isolada.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Layers className={`w-3.5 h-3.5 ${accent.highlightText}`} />
                <span className="font-comic text-lg tracking-wider text-white">
                  HQ Ocidental
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Virada de página 3D fluida com gestos, setas e tela cheia.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className={`w-3.5 h-3.5 ${accent.highlightText}`} />
                <span className="font-comic text-lg tracking-wider text-white">
                  Livro Digital
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Modo contínuo ou folha a folha com filtro Kindle, Sépia, Noturno e luz quente.
              </p>
            </div>
          </div>
        </section>

        {/* Recent Reading History & Saved Bookmarks (LocalStorage) */}
        {(recentHistory.length > 0 || bookmarks.length > 0) && (
          <section className="w-full rounded-2xl backdrop-blur-xl bg-[#090B12]/72 border border-white/12 p-5 sm:p-6 space-y-5">
            {recentHistory.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-mecha text-base sm:text-lg font-bold text-white">
                    Leituras recentes salvas
                  </h2>
                  <span className="text-xs text-zinc-400">
                    Selecione o arquivo para retomar de onde parou
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 border-t border-white/10 pt-4">
                  {recentHistory.map((item) => {
                    const percent = Math.min(
                      100,
                      Math.round((item.lastPage / Math.max(1, item.totalPages)) * 100)
                    );
                    const fileBookmarks = bookmarks
                      .filter((b) => b.fileId === item.fileId)
                      .sort((a, b) => a.pageNumber - b.pageNumber);
                    const coverSrc =
                      coversByFileId[item.fileId] || fallbackCovers[item.fileId];

                    return (
                      <div
                        key={item.fileId}
                        className="group rounded-xl bg-white/[0.035] hover:bg-white/[0.055] border border-white/10 hover:border-white/20 p-3 flex gap-3.5 transition-colors"
                      >
                        {/* Book / Comic / Manga Cover Thumbnail */}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          title={`Reabrir ${item.fileName}`}
                          className="relative w-[74px] sm:w-[82px] aspect-[3/4.2] shrink-0 rounded-lg overflow-hidden bg-zinc-900 border border-white/15 shadow-[0_10px_24px_rgba(0,0,0,0.75)] cursor-pointer group-hover:scale-[1.03] transition-transform"
                        >
                          {coverSrc && (
                            <img
                              src={coverSrc}
                              alt={`Capa de ${item.fileName}`}
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          )}
                          {/* Spine highlight & reading progress strip */}
                          <div
                            className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/55 via-white/10 to-transparent"
                            aria-hidden="true"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/70">
                            <div
                              className="h-full bg-[#E86F3A]"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </button>

                        {/* Details & Actions */}
                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs sm:text-sm font-semibold text-zinc-100 line-clamp-2 leading-snug">
                                {item.fileName}
                              </p>
                              <button
                                type="button"
                                onClick={() => onRemoveHistory(item.fileId)}
                                aria-label={`Remover ${item.fileName} do histórico`}
                                className="p-1.5 -mt-1 -mr-1 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400">
                              <span className="font-mono-num text-zinc-200">
                                Pág {item.lastPage}/{item.totalPages} ({percent}%)
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{MODE_LABELS[item.readingMode]}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatBytes(item.fileSize)}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {fileBookmarks.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1">
                                {fileBookmarks.slice(0, 3).map((bm) => (
                                  <button
                                    key={bm.id}
                                    type="button"
                                    onClick={() => {
                                      onSelectBookmark(bm);
                                      fileInputRef.current?.click();
                                    }}
                                    title={`Abrir ${bm.fileName} na página ${bm.pageNumber}`}
                                    className="px-1.5 py-0.5 rounded bg-white/6 hover:bg-[#E86F3A]/20 border border-white/12 hover:border-[#E86F3A]/50 text-[10px] font-mono-num text-zinc-200 hover:text-[#F59E6C] transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <Bookmark className="w-2.5 h-2.5 text-[#E86F3A]" />
                                    {bm.pageNumber}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span />
                            )}

                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-white/15 hover:border-cyan-400/50 hover:bg-white/8 text-xs font-medium text-zinc-100 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5 ml-auto"
                            >
                              <span>Reabrir</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {bookmarks.length > 0 && (
              <div
                className={`space-y-3 ${
                  recentHistory.length > 0 ? "pt-4 border-t border-white/10" : ""
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-[#E86F3A]" />
                    <h3 className="font-mecha text-sm sm:text-base font-bold text-white">
                      Marcadores salvos ({bookmarks.length})
                    </h3>
                  </div>
                  <span className="text-xs text-zinc-400">
                    Acesse rapidamente suas páginas favoritas
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/4 border border-white/10 hover:border-[#E86F3A]/45 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectBookmark(bm);
                          fileInputRef.current?.click();
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-medium text-zinc-100 truncate">
                          {bm.fileName}
                        </p>
                        <p className="text-[11px] font-mono-num text-[#F59E6C]">
                          Página {bm.pageNumber}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.id)}
                        aria-label={`Remover marcador da página ${bm.pageNumber} de ${bm.fileName}`}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="relative z-10 w-full px-4 pb-5 pt-2 text-center">
        <p className="font-mecha text-[11px] sm:text-xs tracking-[0.2em] uppercase text-zinc-400">
          CRIADO POR <span className={accent.highlightText}>WAGNER SILVA</span>
        </p>
      </footer>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
};

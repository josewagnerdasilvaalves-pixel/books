import React, { useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Columns2,
  Eye,
  FilePlus2,
  HelpCircle,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  BookFilter,
  BookLayout,
  GuidedFocusTarget,
  PdfBookmark,
  ReadingMode,
} from "../types/reader";
import { BOOK_FILTER_META } from "../utils/visionFilters";

interface RetractableHeaderProps {
  visible: boolean;
  pinned: boolean;
  onTogglePin: () => void;
  fileName: string;
  readingMode: ReadingMode;
  onChangeReadingMode: (mode: ReadingMode) => void;
  bookFilter: BookFilter;
  onChangeBookFilter: (filter: BookFilter) => void;
  blueLightFilter: number;
  onChangeBlueLightFilter: (value: number) => void;
  pageBrightness: number;
  onChangePageBrightness: (value: number) => void;
  bookLayout: BookLayout;
  onChangeBookLayout: (layout: BookLayout) => void;
  doublePage: boolean;
  onToggleDoublePage: () => void;
  spreadCoverSolo: boolean;
  onToggleSpreadCoverSolo: () => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  guidedActive: boolean;
  isAnalyzingAI: boolean;
  onToggleGuided: () => void;
  guidedFocusTarget: GuidedFocusTarget;
  onChangeGuidedFocusTarget: (target: GuidedFocusTarget) => void;
  currentPage: number;
  currentFileId: string;
  isCurrentPageBookmarked: boolean;
  onToggleBookmark: () => void;
  bookmarks: PdfBookmark[];
  onJumpToBookmark: (bookmark: PdfBookmark) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenShortcuts: () => void;
  onOpenNewFile: () => void;
  onExitReader: () => void;
}

export const RetractableHeader: React.FC<RetractableHeaderProps> = ({
  visible,
  pinned,
  onTogglePin,
  fileName,
  readingMode,
  onChangeReadingMode,
  bookFilter,
  onChangeBookFilter,
  blueLightFilter,
  onChangeBlueLightFilter,
  pageBrightness,
  onChangePageBrightness,
  bookLayout,
  onChangeBookLayout,
  doublePage,
  onToggleDoublePage,
  spreadCoverSolo,
  onToggleSpreadCoverSolo,
  zoom,
  onChangeZoom,
  guidedActive,
  isAnalyzingAI,
  onToggleGuided,
  guidedFocusTarget,
  onChangeGuidedFocusTarget,
  currentPage,
  currentFileId,
  isCurrentPageBookmarked,
  onToggleBookmark,
  bookmarks,
  onJumpToBookmark,
  onRemoveBookmark,
  isFullscreen,
  onToggleFullscreen,
  onOpenShortcuts,
  onOpenNewFile,
  onExitReader,
}) => {
  const [showBookOptions, setShowBookOptions] = useState(false);
  const [showVisionOptions, setShowVisionOptions] = useState(false);
  const [showBookmarksMenu, setShowBookmarksMenu] = useState(false);

  const isVisionFilterActive =
    bookFilter !== "none" || blueLightFilter > 0 || pageBrightness < 100;
  const isShown =
    visible || pinned || showBookOptions || showVisionOptions || showBookmarksMenu;
  const currentFileBookmarks = bookmarks
    .filter((b) => b.fileId === currentFileId)
    .sort((a, b) => a.pageNumber - b.pageNumber);
  const otherFileBookmarks = bookmarks.filter((b) => b.fileId !== currentFileId);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-transform duration-300 ease-out ${
        isShown ? "translate-y-0" : "-translate-y-full pointer-events-none"
      }`}
    >
      <div className="bg-[#0C0C0F]/92 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Back + File Name */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitReader}
            title="Voltar à biblioteca"
            aria-label="Voltar à biblioteca"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenNewFile}
            title="Abrir outro PDF"
            aria-label="Abrir outro PDF"
            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
          </button>

          <span className="hidden xl:block text-sm font-medium text-zinc-200 truncate max-w-[200px]">
            {fileName}
          </span>
        </div>

        {/* Center: 3-Way Reading Mode Segmented Switch */}
        <div
          role="group"
          aria-label="Modo de leitura"
          className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/10 shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeReadingMode("book")}
            className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              readingMode === "book"
                ? "bg-zinc-100 text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 hidden sm:block" />
            <span>Livro</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeReadingMode("comic")}
            className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              readingMode === "comic"
                ? "bg-zinc-100 text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Columns2 className="w-3.5 h-3.5 hidden sm:block" />
            <span className="hidden sm:inline">HQ Ocidental</span>
            <span className="sm:hidden">HQ</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeReadingMode("manga")}
            className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              readingMode === "manga"
                ? "bg-[#E86F3A] text-zinc-950 font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <span>Mangá</span>
          </button>
        </div>

        {/* Right: Guided AI + Double Page + Effects + Adjustments + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleGuided}
            disabled={isAnalyzingAI && !guidedActive}
            aria-pressed={guidedActive}
            title="Leitura Guiada por IA (balão ou quadro)"
            className={`min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              guidedActive
                ? "bg-[#E86F3A] text-zinc-950"
                : "bg-white/8 hover:bg-white/14 text-zinc-100 border border-white/10"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Leitura Guiada (IA)</span>
            <span className="md:hidden">IA</span>
          </button>

          {/* Double Page Toggle (Wide Screens) */}
          <button
            type="button"
            onClick={onToggleDoublePage}
            aria-pressed={doublePage}
            title={
              doublePage
                ? "Alternar para Página Única"
                : "Alternar para Página Dupla (telas largas)"
            }
            className={`hidden lg:flex min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 items-center gap-1.5 cursor-pointer border ${
              doublePage
                ? "border-zinc-200/40 bg-white/14 text-white"
                : "border-white/10 bg-white/4 text-zinc-400 hover:text-white"
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Página Dupla</span>
          </button>

          {/* Bookmark Current Page + Saved Bookmarks Popover */}
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-pressed={isCurrentPageBookmarked}
              title={
                isCurrentPageBookmarked
                  ? `Remover marcador da página ${currentPage}`
                  : `Salvar página ${currentPage} nos marcadores`
              }
              aria-label={
                isCurrentPageBookmarked
                  ? `Remover marcador da página ${currentPage}`
                  : `Marcar página ${currentPage}`
              }
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer border ${
                isCurrentPageBookmarked
                  ? "border-[#E86F3A]/60 bg-[#E86F3A]/16 text-[#F59E6C]"
                  : "border-white/10 bg-white/4 text-zinc-300 hover:text-white"
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  isCurrentPageBookmarked ? "fill-[#E86F3A] text-[#E86F3A]" : ""
                }`}
              />
              <span className="hidden xl:inline">
                {isCurrentPageBookmarked ? "Marcado" : "Marcar"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowBookmarksMenu((prev) => !prev);
                setShowVisionOptions(false);
                setShowBookOptions(false);
              }}
              aria-expanded={showBookmarksMenu}
              title="Lista de páginas marcadas"
              aria-label="Lista de marcadores"
              className={`min-h-[44px] sm:min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-mono-num transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1 cursor-pointer border ${
                showBookmarksMenu
                  ? "border-[#E86F3A]/60 bg-[#E86F3A]/15 text-white"
                  : "border-white/10 bg-white/4 text-zinc-300 hover:text-white"
              }`}
            >
              <span>{currentFileBookmarks.length}</span>
            </button>

            {showBookmarksMenu && (
              <div className="fixed sm:absolute right-2 sm:right-0 top-15 sm:top-auto sm:mt-2 w-[calc(100vw-16px)] max-w-[330px] sm:w-80 rounded-2xl bg-[#15151A] border border-white/14 shadow-2xl p-4 space-y-3 z-50 max-h-[75vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-[#E86F3A]" />
                    <span className="text-xs font-semibold text-zinc-100">
                      Marcadores Salvos
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBookmarksMenu(false)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onToggleBookmark}
                  className={`w-full py-2 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                    isCurrentPageBookmarked
                      ? "border-[#E86F3A]/50 bg-[#E86F3A]/15 text-[#F59E6C]"
                      : "border-white/12 bg-white/5 hover:bg-white/10 text-zinc-200"
                  }`}
                >
                  <span>
                    {isCurrentPageBookmarked
                      ? `Remover marcador da pág. ${currentPage}`
                      : `Marcar página atual (${currentPage})`}
                  </span>
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      isCurrentPageBookmarked ? "fill-[#E86F3A] text-[#E86F3A]" : ""
                    }`}
                  />
                </button>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-zinc-400 block">
                    Neste arquivo ({currentFileBookmarks.length})
                  </span>
                  {currentFileBookmarks.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-2">
                      Nenhuma página marcada neste PDF ainda.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {currentFileBookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border ${
                            bm.pageNumber === currentPage
                              ? "border-[#E86F3A]/50 bg-[#E86F3A]/12"
                              : "border-white/8 bg-white/4 hover:bg-white/8"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToBookmark(bm);
                              setShowBookmarksMenu(false);
                            }}
                            className="flex-1 text-left flex items-center gap-2 min-w-0 cursor-pointer"
                          >
                            <span className="font-mono-num text-xs font-semibold text-[#F59E6C] shrink-0">
                              Pág. {bm.pageNumber}
                            </span>
                            {bm.pageNumber === currentPage && (
                              <span className="text-[10px] text-zinc-400">
                                (atual)
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(bm.id)}
                            aria-label={`Remover marcador página ${bm.pageNumber}`}
                            className="p-1 rounded-md text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {otherFileBookmarks.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <span className="text-[11px] text-zinc-400 block">
                      Outros arquivos ({otherFileBookmarks.length})
                    </span>
                    <div className="space-y-1">
                      {otherFileBookmarks.slice(0, 6).map((bm) => (
                        <div
                          key={bm.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-white/8 bg-white/3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToBookmark(bm);
                              setShowBookmarksMenu(false);
                            }}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <p className="text-[11px] text-zinc-200 truncate">
                              {bm.fileName}
                            </p>
                            <p className="text-[10px] font-mono-num text-zinc-400">
                              Página {bm.pageNumber}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(bm.id)}
                            aria-label={`Remover marcador de ${bm.fileName}`}
                            className="p-1 rounded-md text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Vision & Kindle Eye-Comfort Filter Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowVisionOptions((prev) => !prev);
                setShowBookOptions(false);
                setShowBookmarksMenu(false);
              }}
              aria-expanded={showVisionOptions}
              title="Filtro de Luz, Conforto Visual e Modo Kindle (Livros e Mangás)"
              aria-label="Filtro de Luz e Modo Kindle"
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer border ${
                showVisionOptions || isVisionFilterActive
                  ? "border-amber-400/50 bg-amber-400/14 text-amber-200"
                  : "border-white/10 bg-white/4 text-zinc-300 hover:text-white"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">
                {bookFilter === "kindle"
                  ? "Kindle"
                  : blueLightFilter > 0
                    ? `Luz ${blueLightFilter}%`
                    : "Conforto"}
              </span>
            </button>

            {showVisionOptions && (
              <div className="fixed sm:absolute right-2 sm:right-0 top-15 sm:top-auto sm:mt-2 w-[calc(100vw-16px)] max-w-[330px] sm:w-80 rounded-2xl bg-[#15151A] border border-white/14 shadow-2xl p-4 space-y-4 z-50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-amber-300" />
                    <span className="text-xs font-semibold text-zinc-100">
                      Filtro de Luz &amp; Kindle
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVisionOptions(false)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                {/* One-tap Kindle Comfort Preset */}
                <button
                  type="button"
                  onClick={() => {
                    if (bookFilter === "kindle" && blueLightFilter >= 20) {
                      onChangeBookFilter("none");
                      onChangeBlueLightFilter(0);
                      onChangePageBrightness(100);
                    } else {
                      onChangeBookFilter("kindle");
                      onChangeBlueLightFilter(25);
                      onChangePageBrightness(94);
                    }
                  }}
                  className={`w-full py-2.5 px-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    bookFilter === "kindle"
                      ? "border-amber-300/60 bg-amber-300/14 text-amber-100"
                      : "border-white/12 bg-white/5 hover:bg-white/10 text-zinc-200"
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold">
                      Modo Kindle Paper (Anti-Fadiga)
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Papel fosco E-Ink + filtro de luz suave
                    </p>
                  </div>
                  <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-black/40 border border-white/10 shrink-0">
                    {bookFilter === "kindle" ? "Ativo" : "Ativar"}
                  </span>
                </button>

                {/* 4 Image Modes for Books, Mangas, and HQs */}
                <div className="space-y-2">
                  <span className="text-xs text-zinc-400 block">
                    Filtro de imagem (Livros, Mangás e HQs)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["none", "kindle", "sepia", "night"] as const).map((id) => {
                      const opt = BOOK_FILTER_META[id];
                      const active = bookFilter === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onChangeBookFilter(id)}
                          className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2 ${
                            active
                              ? "border-amber-300/70 bg-white/12 text-white"
                              : "border-white/10 bg-white/4 text-zinc-300 hover:bg-white/8"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full border shrink-0 ${opt.swatchBg} ${opt.swatchBorder}`}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-medium truncate">
                            {opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Blue Light Filter Slider */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300 flex items-center gap-1.5">
                      <SunMedium className="w-3.5 h-3.5 text-amber-300" />
                      Filtro de Luz Azul
                    </span>
                    <span className="font-mono-num text-amber-200">
                      {blueLightFilter}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={5}
                    value={blueLightFilter}
                    onChange={(e) =>
                      onChangeBlueLightFilter(Number(e.target.value))
                    }
                    aria-label="Intensidade do filtro de luz azul"
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {[0, 25, 50, 75].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeBlueLightFilter(preset)}
                        className={`py-1 rounded-lg text-[11px] font-mono-num cursor-pointer transition-colors ${
                          blueLightFilter === preset
                            ? "bg-amber-400 text-zinc-950 font-semibold"
                            : "bg-white/6 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {preset === 0 ? "Off" : `${preset}%`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Soft Page Brightness Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">Brilho da página</span>
                    <span className="font-mono-num text-zinc-200">
                      {pageBrightness}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={55}
                    max={100}
                    step={5}
                    value={pageBrightness}
                    onChange={(e) =>
                      onChangePageBrightness(Number(e.target.value))
                    }
                    aria-label="Brilho da página"
                    className="w-full accent-zinc-200 cursor-pointer"
                  />
                </div>

                {isVisionFilterActive && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeBookFilter("none");
                      onChangeBlueLightFilter(0);
                      onChangePageBrightness(100);
                    }}
                    className="w-full py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Restaurar imagem original
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Settings Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowBookOptions((prev) => !prev);
                setShowVisionOptions(false);
                setShowBookmarksMenu(false);
              }}
              aria-expanded={showBookOptions}
              title="Ajustes de visualização e leitura"
              aria-label="Ajustes de visualização e leitura"
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                showBookOptions
                  ? "border-white/30 bg-white/15 text-white"
                  : "border-white/10 bg-white/4 text-zinc-300 hover:text-white"
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {showBookOptions && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#15151A] border border-white/12 shadow-2xl p-4 space-y-4 z-50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">
                    Ajustes de Leitura
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowBookOptions(false)}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                {/* AI Guided Focus Target (Balão vs Quadro) */}
                <div className="space-y-2">
                  <span className="text-xs text-zinc-400 block">
                    Foco da Leitura Guiada (IA)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/5">
                    <button
                      type="button"
                      onClick={() => onChangeGuidedFocusTarget("balao")}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        guidedFocusTarget === "balao"
                          ? "bg-[#E86F3A] text-zinc-950 font-semibold"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Por Balão
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeGuidedFocusTarget("quadro")}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        guidedFocusTarget === "quadro"
                          ? "bg-[#E86F3A] text-zinc-950 font-semibold"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Por Quadro
                    </button>
                  </div>
                </div>

                {/* Double Page & Manga Pairing Offset */}
                <div className="space-y-2">
                  <span className="text-xs text-zinc-400 block">
                    Visualização em telas largas
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        if (doublePage) onToggleDoublePage();
                        onChangeBookLayout("single");
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        !doublePage && bookLayout === "single"
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Página Única
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!doublePage) onToggleDoublePage();
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        doublePage
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Página Dupla
                    </button>
                  </div>

                  {doublePage && (
                    <button
                      type="button"
                      onClick={onToggleSpreadCoverSolo}
                      className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between text-xs text-zinc-200 cursor-pointer"
                    >
                      <span>Capa isolada (padrão mangá)</span>
                      <span
                        className={`font-mono-num ${
                          spreadCoverSolo ? "text-[#E86F3A]" : "text-zinc-500"
                        }`}
                      >
                        {spreadCoverSolo ? "Ativo (1 | 2-3)" : "Desativado (1-2)"}
                      </span>
                    </button>
                  )}
                </div>

                {/* Continuous Scroll for Book Mode */}
                <div className="space-y-2">
                  <span className="text-xs text-zinc-400 block">
                    Rolagem do Modo Livro
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/5">
                    <button
                      type="button"
                      onClick={() => onChangeBookLayout("single")}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        bookLayout === "single"
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Folha a folha
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeReadingMode("book");
                        onChangeBookLayout("continuous");
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        bookLayout === "continuous" && readingMode === "book"
                          ? "bg-zinc-100 text-zinc-950"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Contínuo
                    </button>
                  </div>
                </div>

                {/* Zoom Controls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Zoom</span>
                    <span className="font-mono-num text-zinc-200">
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeZoom(Math.max(0.6, Number((zoom - 0.15).toFixed(2))))
                      }
                      aria-label="Diminuir zoom"
                      className="min-h-[36px] flex-1 rounded-lg bg-white/6 hover:bg-white/12 flex items-center justify-center text-zinc-200 cursor-pointer"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeZoom(1)}
                      className="min-h-[36px] px-3 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-mono-num text-zinc-200 cursor-pointer"
                    >
                      100%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeZoom(Math.min(2.4, Number((zoom + 0.15).toFixed(2))))
                      }
                      aria-label="Aumentar zoom"
                      className="min-h-[36px] flex-1 rounded-lg bg-white/6 hover:bg-white/12 flex items-center justify-center text-zinc-200 cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Color Filter */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Filtro de conforto visual</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/5">
                    {(
                      [
                        { id: "none", label: "Original" },
                        { id: "kindle", label: "Kindle" },
                        { id: "sepia", label: "Sépia" },
                        { id: "night", label: "Noturno" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeBookFilter(opt.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                          bookFilter === opt.id
                            ? "bg-zinc-100 text-zinc-950"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
            aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-white/10 bg-white/4 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-[#E86F3A]" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          {/* Keyboard Shortcuts Help Button */}
          <button
            type="button"
            onClick={() => {
              setShowBookOptions(false);
              setShowVisionOptions(false);
              setShowBookmarksMenu(false);
              onOpenShortcuts();
            }}
            title="Atalhos de teclado (?)"
            aria-label="Atalhos de teclado"
            className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-white/10 bg-white/4 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePin}
            title={pinned ? "Desafixar barra superior" : "Fixar barra superior"}
            aria-label={pinned ? "Desafixar barra superior" : "Fixar barra superior"}
            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            {pinned ? (
              <PinOff className="w-4 h-4 text-[#E86F3A]" />
            ) : (
              <Pin className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

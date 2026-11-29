import React from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Columns2,
  Eye,
  FilePlus2,
  HelpCircle,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  SunMedium,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  BookFilter,
  BookLayout,
  PdfBookmark,
  ReadingMode,
} from "../types/reader";
import { BOOK_FILTER_META } from "../utils/visionFilters";

interface MobileToolsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  currentPage: number;
  totalPages: number;
  currentFileId: string;
  readingMode: ReadingMode;
  onChangeReadingMode: (mode: ReadingMode) => void;
  bookLayout: BookLayout;
  onChangeBookLayout: (layout: BookLayout) => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  bookFilter: BookFilter;
  onChangeBookFilter: (filter: BookFilter) => void;
  blueLightFilter: number;
  onChangeBlueLightFilter: (value: number) => void;
  pageBrightness: number;
  onChangePageBrightness: (value: number) => void;
  isCurrentPageBookmarked: boolean;
  onToggleBookmark: () => void;
  bookmarks: PdfBookmark[];
  onJumpToBookmark: (bookmark: PdfBookmark) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onLockScreen: () => void;
  onOpenShortcuts: () => void;
  onOpenNewFile: () => void;
  onExitReader: () => void;
}

export const MobileToolsDrawer: React.FC<MobileToolsDrawerProps> = ({
  isOpen,
  onClose,
  fileName,
  currentPage,
  totalPages,
  currentFileId,
  readingMode,
  onChangeReadingMode,
  bookLayout,
  onChangeBookLayout,
  zoom,
  onChangeZoom,
  bookFilter,
  onChangeBookFilter,
  blueLightFilter,
  onChangeBlueLightFilter,
  pageBrightness,
  onChangePageBrightness,
  isCurrentPageBookmarked,
  onToggleBookmark,
  bookmarks,
  onJumpToBookmark,
  onRemoveBookmark,
  isFullscreen,
  onToggleFullscreen,
  onLockScreen,
  onOpenShortcuts,
  onOpenNewFile,
  onExitReader,
}) => {
  if (!isOpen) return null;

  const currentFileBookmarks = bookmarks
    .filter((b) => b.fileId === currentFileId)
    .sort((a, b) => a.pageNumber - b.pageNumber);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ferramentas de leitura"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[86dvh] rounded-t-3xl sm:rounded-2xl bg-[#121319] border-t sm:border border-white/15 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E86F3A]/15 border border-[#E86F3A]/40 flex items-center justify-center text-[#E86F3A] shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">
                Ferramentas de Leitura
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                {fileName} · Pág. {currentPage}/{totalPages}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ferramentas"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/6 hover:bg-white/12 text-zinc-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-5 overflow-y-auto overscroll-contain">
          {/* Quick Immersion Actions: Tela Cheia & Bloquear Tela */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onToggleFullscreen}
              className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                isFullscreen
                  ? "border-[#E86F3A]/60 bg-[#E86F3A]/18 text-[#F59E6C]"
                  : "border-white/12 bg-white/5 text-zinc-100 hover:bg-white/10"
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
              <span>{isFullscreen ? "Sair Tela Cheia" : "Tela Cheia"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLockScreen();
              }}
              className="min-h-[46px] px-3 py-2 rounded-xl border border-[#E86F3A]/45 bg-[#E86F3A]/14 hover:bg-[#E86F3A]/22 text-xs font-semibold text-[#F59E6C] flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Lock className="w-4 h-4" />
              <span>Bloquear Tela</span>
            </button>
          </div>

          {/* Reading Mode */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-400 block">
              Modo de Leitura
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => onChangeReadingMode("book")}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                  readingMode === "book"
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "text-zinc-300"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Livro</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeReadingMode("comic")}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                  readingMode === "comic"
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "text-zinc-300"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>HQ</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeReadingMode("manga")}
                className={`min-h-[40px] px-2 rounded-lg text-xs font-medium flex items-center justify-center cursor-pointer ${
                  readingMode === "manga"
                    ? "bg-[#E86F3A] text-zinc-950 font-semibold"
                    : "text-zinc-300"
                }`}
              >
                <span>Mangá</span>
              </button>
            </div>
          </div>

          {/* Manual Zoom Controls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-400">
                Zoom Manual (ou pinça com 2 dedos)
              </span>
              <span className="font-mono-num font-semibold text-zinc-100">
                {Math.round(zoom * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeZoom(Math.max(0.7, Number((zoom - 0.25).toFixed(2))))
                }
                aria-label="Diminuir zoom"
                className="min-h-[42px] flex-1 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 flex items-center justify-center text-zinc-100 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeZoom(1)}
                className="min-h-[42px] px-4 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-mono-num text-zinc-100 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>100%</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeZoom(Math.min(4, Number((zoom + 0.25).toFixed(2))))
                }
                aria-label="Aumentar zoom"
                className="min-h-[42px] flex-1 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 flex items-center justify-center text-zinc-100 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Book Scroll Mode */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-400 block">
              Estilo de Rolagem
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
              <button
                type="button"
                onClick={() => onChangeBookLayout("single")}
                className={`min-h-[38px] rounded-lg text-xs font-medium cursor-pointer ${
                  bookLayout === "single"
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "text-zinc-300"
                }`}
              >
                Folha a folha (3D)
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeReadingMode("book");
                  onChangeBookLayout("continuous");
                }}
                className={`min-h-[38px] rounded-lg text-xs font-medium cursor-pointer ${
                  bookLayout === "continuous" && readingMode === "book"
                    ? "bg-zinc-100 text-zinc-950 font-semibold"
                    : "text-zinc-300"
                }`}
              >
                Rolagem Contínua
              </button>
            </div>
          </div>

          {/* Eye Comfort & Kindle Filters */}
          <div className="space-y-3 pt-1 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-300" />
                Conforto Visual &amp; Kindle
              </span>
              {(bookFilter !== "none" ||
                blueLightFilter > 0 ||
                pageBrightness < 100) && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeBookFilter("none");
                    onChangeBlueLightFilter(0);
                    onChangePageBrightness(100);
                  }}
                  className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                >
                  Restaurar
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(["none", "kindle", "sepia", "night"] as const).map((id) => {
                const opt = BOOK_FILTER_META[id];
                const active = bookFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeBookFilter(id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer ${
                      active
                        ? "border-amber-300/70 bg-white/12 text-white"
                        : "border-white/10 bg-white/4 text-zinc-300"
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

            <div className="space-y-1.5">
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
            </div>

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
                onChange={(e) => onChangePageBrightness(Number(e.target.value))}
                aria-label="Brilho da página"
                className="w-full accent-zinc-200 cursor-pointer"
              />
            </div>
          </div>

          {/* Bookmarks */}
          <div className="space-y-2.5 pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={onToggleBookmark}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                isCurrentPageBookmarked
                  ? "border-[#E86F3A]/60 bg-[#E86F3A]/16 text-[#F59E6C]"
                  : "border-white/12 bg-white/5 text-zinc-100"
              }`}
            >
              <span>
                {isCurrentPageBookmarked
                  ? `Remover marcador da pág. ${currentPage}`
                  : `Marcar página atual (${currentPage})`}
              </span>
              <Bookmark
                className={`w-4 h-4 ${
                  isCurrentPageBookmarked ? "fill-[#E86F3A] text-[#E86F3A]" : ""
                }`}
              />
            </button>

            {currentFileBookmarks.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-zinc-400 block">
                  Marcadores neste arquivo ({currentFileBookmarks.length})
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {currentFileBookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl border border-white/10 bg-white/4"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToBookmark(bm);
                          onClose();
                        }}
                        className="text-xs font-mono-num text-[#F59E6C] flex-1 text-left cursor-pointer"
                      >
                        Pág. {bm.pageNumber}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.id)}
                        aria-label={`Remover marcador página ${bm.pageNumber}`}
                        className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* File & Library Navigation */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewFile();
              }}
              className="min-h-[42px] px-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Abrir PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShortcuts();
              }}
              className="min-h-[42px] px-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Atalhos</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onExitReader();
              }}
              className="min-h-[42px] px-2 py-2 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 text-[11px] font-medium text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Início</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

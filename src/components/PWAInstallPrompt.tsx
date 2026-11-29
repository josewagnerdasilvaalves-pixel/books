import React, { useEffect, useState } from "react";
import {
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";

const BANNER_DISMISSED_KEY = "koma_pwa_banner_dismissed";

interface InstallGuideModalProps {
  isOpen: boolean;
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isOpen,
  isIOS,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#111218] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Ícone do Koma"
              className="w-10 h-10 rounded-xl border border-white/15 shrink-0"
            />
            <div>
              <h3
                id="pwa-guide-title"
                className="font-mecha text-sm sm:text-base font-bold text-white"
              >
                {isIOS
                  ? "Adicionar à Tela de Início (iPhone/iPad)"
                  : "Adicionar à Tela Inicial do Celular"}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Abra o Koma em tela cheia como um app nativo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar instruções de instalação"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs sm:text-sm text-zinc-200">
          {isIOS ? (
            <>
              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <Share className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">
                    1. Toque em Compartilhar
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Na barra inferior do Safari, toque no ícone de quadrado com
                    seta para cima.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">
                    2. Escolha &ldquo;Adicionar à Tela de Início&rdquo;
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Role o menu para baixo, selecione a opção e confirme em{" "}
                    <span className="text-zinc-200 font-medium">Adicionar</span>.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <MoreVertical className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">
                    1. Abra o menu do navegador
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Toque nos três pontinhos (<span className="text-zinc-200">⋮</span>)
                    no canto superior direito do Chrome ou navegador.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                  <PlusSquare className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-white">
                    2. Toque em &ldquo;Adicionar à tela inicial&rdquo; ou
                    &ldquo;Instalar app&rdquo;
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    O ícone do Koma aparecerá na área de trabalho do celular para
                    leitura em tela cheia.
                  </p>
                </div>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] mt-1 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Automatic mobile prompt shown as soon as a user opens the site on a phone,
 * offering 1-tap installation (Android/Chromium) or guided Safari/browser steps.
 * Suppressed automatically when already running in standalone PWA mode.
 */
export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMobile, install } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(BANNER_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [visible, setVisible] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    if (isInstalled || !isMobile || dismissed) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [isInstalled, isMobile, dismissed]);

  if (isInstalled) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    setVisible(false);
    try {
      sessionStorage.setItem(BANNER_DISMISSED_KEY, "1");
    } catch {
      // ignore storage failure
    }
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setVisible(false);
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {visible && !dismissed && (
        <aside
          aria-label="Adicionar aplicativo à tela inicial do celular"
          className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-sm rounded-2xl bg-[#111218]/96 backdrop-blur-xl border border-cyan-400/35 shadow-[0_18px_50px_rgba(0,0,0,0.8)] p-4 text-zinc-100"
        >
          <div className="flex items-start gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Koma App"
              className="w-12 h-12 rounded-xl border border-white/15 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-mecha text-sm font-bold text-white leading-snug">
                  Colocar Koma na tela inicial
                </h2>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Fechar aviso de instalação"
                  className="p-1 -mt-1 -mr-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                Adicione o ícone à área de trabalho do celular para ler mangás,
                HQs e livros em tela cheia sem barra do navegador.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={handleInstallAction}
                  className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Adicionar à Tela Inicial</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
                >
                  Agora não
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      <InstallGuideModal
        isOpen={showGuideModal}
        isIOS={isIOS}
        onClose={() => setShowGuideModal(false)}
      />
    </>
  );
};

/**
 * Compact header button so users can install or reopen instructions anytime.
 * Automatically hidden when already running in standalone mode.
 */
export const PWAInstallHeaderButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMobile, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Show on mobile (native or iOS/fallback guide) or desktop when Chromium install prompt is ready
  if (!isMobile && !isInstallable) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Instalar Koma na tela inicial"
        aria-label="Instalar aplicativo na tela inicial"
        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 backdrop-blur-md border border-cyan-400/40 text-xs font-medium text-cyan-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5 text-cyan-300" />
        <span className="hidden sm:inline">Instalar App</span>
      </button>

      <InstallGuideModal
        isOpen={showGuideModal}
        isIOS={isIOS}
        onClose={() => setShowGuideModal(false)}
      />
    </>
  );
};

/**
 * Subtle connectivity indicator when the user is offline.
 */
export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 px-3 py-1.5 text-xs font-semibold text-zinc-950 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modo offline — leitor local ativo</span>
    </div>
  );
};

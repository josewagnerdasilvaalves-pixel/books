import React from "react";
import { HelpCircle, Keyboard, X } from "lucide-react";

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  note?: string;
}

const SHORTCUTS: ShortcutItem[] = [
  {
    keys: ["→"],
    description: "Avançar página",
    note: "No modo Mangá: volta",
  },
  {
    keys: ["←"],
    description: "Voltar página",
    note: "No modo Mangá: avança",
  },
  {
    keys: ["Espaço"],
    description: "Avançar página",
  },
  {
    keys: ["+"],
    description: "Aumentar zoom manual",
  },
  {
    keys: ["-"],
    description: "Diminuir zoom manual",
  },
  {
    keys: ["0"],
    description: "Resetar zoom para 100%",
  },
  {
    keys: ["Home"],
    description: "Ir para a primeira página",
  },
  {
    keys: ["End"],
    description: "Ir para a última página",
  },
  {
    keys: ["F"],
    description: "Alternar modo tela cheia",
  },
  {
    keys: ["L"],
    description: "Bloquear ou desbloquear a tela (modo imersão)",
  },
  {
    keys: ["H"],
    description: "Ocultar ou exibir os menus do leitor",
  },
  {
    keys: ["Esc"],
    description: "Fechar janela aberta",
  },
  {
    keys: ["?"],
    description: "Abrir ou fechar esta lista de atalhos",
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#13141B] border border-white/15 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E86F3A]/15 border border-[#E86F3A]/35 flex items-center justify-center text-[#E86F3A]">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="shortcuts-modal-title"
                className="text-sm font-semibold text-white"
              >
                Atalhos de Teclado
              </h2>
              <p className="text-[11px] text-zinc-400">
                Navegação rápida durante a leitura
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de atalhos"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 divide-y divide-white/8 max-h-[70vh] overflow-y-auto">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys.join("+")}
              className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm text-zinc-200">
                  {item.description}
                </p>
                {item.note && (
                  <p className="text-[11px] text-zinc-400">{item.note}</p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2.5 py-1 rounded-md bg-white/8 border border-white/18 text-[11px] font-mono-num font-semibold text-zinc-100 shadow-inner min-w-[32px] text-center"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 bg-white/[0.02] border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-zinc-500" />
            Pressione Esc para fechar
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};

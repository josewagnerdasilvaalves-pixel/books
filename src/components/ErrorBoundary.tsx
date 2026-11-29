import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Erro inesperado na interface.",
    };
  }

  componentDidCatch(error: Error): void {
    console.error("[Koma ErrorBoundary]", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#131317] border border-white/12 p-6 space-y-4">
            <h1 className="font-display text-xl font-semibold text-white">
              Algo interrompeu a renderização
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {this.state.message}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl bg-[#E86F3A] hover:bg-[#D55E2B] text-zinc-950 font-semibold text-xs cursor-pointer"
              >
                Recarregar aplicativo
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/8 text-zinc-200 font-medium text-xs cursor-pointer"
              >
                Limpar cache local e recarregar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

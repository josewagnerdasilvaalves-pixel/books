import React, { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";

interface ScreenLockControlProps {
  isLocked: boolean;
  onUnlock: () => void;
}

const HOLD_DURATION_MS = 750;
const DOUBLE_TAP_WINDOW_MS = 420;

export const ScreenLockControl: React.FC<ScreenLockControlProps> = ({
  isLocked,
  onUnlock,
}) => {
  const [holdProgress, setHoldProgress] = useState(0);
  const [showHint, setShowHint] = useState(false);

  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const hintTimerRef = useRef<number | null>(null);
  const unlockedByHoldRef = useRef(false);

  const stopHold = () => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    setHoldProgress(0);
  };

  useEffect(() => {
    if (!isLocked) {
      stopHold();
      setShowHint(false);
    }
    return () => {
      stopHold();
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, [isLocked]);

  if (!isLocked) return null;

  const triggerHint = () => {
    setShowHint(true);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setShowHint(false);
    }, 2600);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    unlockedByHoldRef.current = false;
    stopHold();

    const start = performance.now();
    holdStartRef.current = start;

    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      setHoldProgress(pct);

      if (elapsed >= HOLD_DURATION_MS) {
        unlockedByHoldRef.current = true;
        stopHold();
        onUnlock();
        return;
      }
      holdRafRef.current = requestAnimationFrame(tick);
    };

    holdRafRef.current = requestAnimationFrame(tick);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    e.stopPropagation();
    const wasHeld = unlockedByHoldRef.current;
    stopHold();
    if (wasHeld) return;

    const now = Date.now();
    if (now - lastTapRef.current <= DOUBLE_TAP_WINDOW_MS) {
      lastTapRef.current = 0;
      onUnlock();
    } else {
      lastTapRef.current = now;
      triggerHint();
    }
  };

  return (
    <div
      className="fixed top-3 right-3 z-50 flex flex-col items-end gap-2 select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={stopHold}
        onPointerLeave={stopHold}
        onContextMenu={(e) => e.preventDefault()}
        title="Toque 2x ou segure para desbloquear a tela"
        aria-label="Tela bloqueada. Toque duas vezes ou segure para desbloquear"
        className="relative overflow-hidden min-h-[40px] px-3.5 py-2 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-[#E86F3A]/45 text-xs font-medium text-zinc-100 shadow-xl flex items-center gap-2 cursor-pointer transition-opacity opacity-70 hover:opacity-100 touch-none"
      >
        {/* Hold Progress Fill */}
        {holdProgress > 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-[#E86F3A]/40 transition-none"
            style={{ width: `${holdProgress}%` }}
          />
        )}
        <Lock className="relative z-10 w-3.5 h-3.5 text-[#E86F3A]" />
        <span className="relative z-10 whitespace-nowrap">
          Tela bloqueada
        </span>
      </button>

      {showHint && (
        <div
          role="status"
          className="px-3 py-1.5 rounded-xl bg-[#13141B]/95 border border-white/15 shadow-xl text-[11px] text-zinc-200 whitespace-nowrap"
        >
          Toque 2x ou segure o cadeado para desbloquear
        </div>
      )}
    </div>
  );
};

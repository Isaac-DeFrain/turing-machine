import { useCallback, useEffect, useRef, useState } from "react";

const HOLD_MS = 500;
const FADE_MS = 500;

export function useActivityFlash() {
  const [label, setLabel] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [pulse, setPulse] = useState(0);
  const holdTimerRef = useRef<number | undefined>(undefined);
  const resetTimerRef = useRef<number | undefined>(undefined);

  const clearTimers = useCallback(() => {
    window.clearTimeout(holdTimerRef.current);
    window.clearTimeout(resetTimerRef.current);
  }, []);

  const flash = useCallback(
    (next: string) => {
      clearTimers();
      setLabel(next);
      setPulse((n) => n + 1);
      setVisible(true);

      holdTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        resetTimerRef.current = window.setTimeout(() => {
          setLabel(null);
        }, FADE_MS);
      }, HOLD_MS);
    },
    [clearTimers],
  );

  const clearFlash = useCallback(() => {
    clearTimers();
    setLabel(null);
    setVisible(false);
  }, [clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);
  return { label, visible, pulse, fadeMs: FADE_MS, flash, clearFlash };
}

import { useEffect } from "react";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  ) {
    return true;
  }

  return target.isContentEditable;
}

/**
 * Runs a shortcut handler after suppressing the browser’s default key action.
 *
 * @param stopPropagation When true, also stops bubbling (e.g. Space on a focused button).
 */
function preventDefaultThen(
  event: KeyboardEvent,
  action: () => void,
  stopPropagation = false,
): void {
  event.preventDefault();
  if (stopPropagation) {
    event.stopPropagation();
  }
  action();
}

interface UseSimulationKeyboardOptions {
  active: boolean;
  canStep: boolean;
  canRewind: boolean;
  playing: boolean;
  unwinding: boolean;
  onStep: () => void;
  onRewind: () => void;
  onPlayPause: () => void;
  onUnwindPlayPause: () => void;
}

export function useSimulationKeyboard({
  active,
  canStep,
  canRewind,
  playing,
  unwinding,
  onStep,
  onRewind,
  onPlayPause,
  onUnwindPlayPause,
}: UseSimulationKeyboardOptions): void {
  useEffect(() => {
    if (!active) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) {
        return;
      }

      if (isEditableTarget(event.target)) {
        return;
      }

      if (event.key === " " || event.code === "Space") {
        if (event.repeat) {
          return;
        }

        if (event.shiftKey) {
          if (!unwinding && !canRewind) {
            return;
          }

          preventDefaultThen(event, onUnwindPlayPause, true);
          return;
        }

        if (!playing && !canStep) {
          return;
        }

        preventDefaultThen(event, onPlayPause, true);
        return;
      }

      if (event.key !== "Enter") {
        return;
      }

      if (event.shiftKey) {
        if (!canRewind) {
          return;
        }

        preventDefaultThen(event, onRewind);
        return;
      }

      if (!canStep) {
        return;
      }

      preventDefaultThen(event, onStep);
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [
    active,
    canStep,
    canRewind,
    playing,
    unwinding,
    onStep,
    onRewind,
    onPlayPause,
    onUnwindPlayPause,
  ]);
}

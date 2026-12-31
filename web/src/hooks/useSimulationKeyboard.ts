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

interface UseSimulationKeyboardOptions {
  active: boolean;
  canStep: boolean;
  canRewind: boolean;
  onStep: () => void;
  onRewind: () => void;
}

export function useSimulationKeyboard({
  active,
  canStep,
  canRewind,
  onStep,
  onRewind,
}: UseSimulationKeyboardOptions): void {
  useEffect(() => {
    if (!active) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.isComposing) {
        return;
      }

      if (isEditableTarget(event.target)) {
        return;
      }

      if (event.shiftKey) {
        if (!canRewind) {
          return;
        }
        event.preventDefault();
        onRewind();
        return;
      }

      if (!canStep) {
        return;
      }

      event.preventDefault();
      onStep();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, canStep, canRewind, onStep, onRewind]);
}

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactElement,
} from "react";

const FADE_MS = 500;
const SHOW_DELAY_MS = 600;
const INACTIVITY_MS = 100;

interface HoverInfoProps {
  info: string;
  children: ReactElement;
}

export function HoverInfo({ info, children }: HoverInfoProps) {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const showTimerRef = useRef<number | undefined>(undefined);
  const hideTimerRef = useRef<number | undefined>(undefined);
  const rootRef = useRef<HTMLSpanElement>(null);

  visibleRef.current = visible;

  const clearShowTimer = useCallback(() => {
    window.clearTimeout(showTimerRef.current);
    showTimerRef.current = undefined;
  }, []);

  const clearHideTimer = useCallback(() => {
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = undefined;
  }, []);

  const clearTimers = useCallback(() => {
    clearShowTimer();
    clearHideTimer();
  }, [clearHideTimer, clearShowTimer]);

  const resetPanelTimer = useCallback(() => {
    clearHideTimer();
    if (visibleRef.current) {
      return;
    }

    clearShowTimer();
    showTimerRef.current = window.setTimeout(() => {
      setVisible(true);
    }, SHOW_DELAY_MS);
  }, [clearHideTimer, clearShowTimer]);

  const scheduleHide = useCallback(() => {
    clearShowTimer();
    clearHideTimer();

    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
    }, INACTIVITY_MS);
  }, [clearHideTimer, clearShowTimer]);

  const handleBlurCapture = useCallback(
    (event: FocusEvent<HTMLSpanElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Node && rootRef.current?.contains(next)) {
        return;
      }
      scheduleHide();
    },
    [scheduleHide],
  );

  useEffect(() => () => clearTimers(), [clearTimers]);

  const wrappedChild = useMemo(() => {
    if (
      !isValidElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>(
        children,
      )
    ) {
      return children;
    }

    const { onClick: childOnClick } = children.props;

    return cloneElement(children, {
      onClick: (event: MouseEvent<HTMLElement>) => {
        childOnClick?.(event);
        resetPanelTimer();
      },
    });
  }, [children, resetPanelTimer]);

  return (
    <span
      ref={rootRef}
      className="group/info relative inline-flex max-w-full opacity-100 has-[button:disabled]:cursor-not-allowed"
      onMouseEnter={resetPanelTimer}
      onMouseLeave={scheduleHide}
      onFocusCapture={resetPanelTimer}
      onBlurCapture={handleBlurCapture}
    >
      {wrappedChild}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 group-has-[button:disabled]/info:pointer-events-auto"
        onPointerDown={resetPanelTimer}
      />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-[calc(100%+0.5rem)] left-1/2 z-20 w-56 -translate-x-1/2 rounded-md border border-line bg-panel px-2.5 py-2 text-left text-xs font-normal leading-snug text-ink shadow-md transition-opacity ease-out"
        style={{
          opacity: visible ? 1 : 0,
          transitionDuration: `${FADE_MS}ms`,
        }}
      >
        {info}
      </span>
    </span>
  );
}

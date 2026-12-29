import { type RefObject, useEffect, useRef, useState } from "react";

interface TapeProps {
  head: number;
  renderWindow: (left: number, right: number) => string;
  lastWrite?: { index: number; stepCount: number };
}

const CELL_CLASSES =
  "w-10 rounded border px-1 py-1.5 text-center font-mono shrink-0";

const MIN_VISIBLE_CELLS = 3;

function useVisibleCellCount(containerRef: RefObject<HTMLDivElement | null>) {
  const [count, setCount] = useState(11);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const measure = () => {
      const width = container.clientWidth;
      const probe = container.querySelector<HTMLElement>("[data-tape-probe]");
      const cellWidth = probe?.offsetWidth ?? 40;
      const gap =
        probe && probe.nextElementSibling instanceof HTMLElement
          ? probe.nextElementSibling.offsetLeft -
            probe.offsetLeft -
            probe.offsetWidth
          : 6;

      const slot = cellWidth + Math.max(0, gap);
      let visible = Math.floor((width + gap) / slot);
      if (visible < MIN_VISIBLE_CELLS) {
        visible = MIN_VISIBLE_CELLS;
      }
      if (visible % 2 === 0) {
        visible -= 1;
      }
      setCount(visible);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  return count;
}

export function Tape({ head, renderWindow, lastWrite }: TapeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const visibleCount = useVisibleCellCount(containerRef);
  const radius = (visibleCount - 1) / 2;
  const left = head - radius;
  const right = head + radius;
  const symbols = renderWindow(left, right);

  return (
    <div>
      <p className="mb-2 text-sm text-muted">Tape</p>
      <div className="relative">
        <div
          ref={containerRef}
          className="flex flex-nowrap justify-center gap-1.5 overflow-hidden"
          aria-label="Tape cells around head"
        >
          {symbols.split("").map((symbol, i) => {
            const index = left + i;
            const isHead = index === head;
            const wroteHere =
              lastWrite !== undefined && lastWrite.index === index;
            const cellKey = wroteHere
              ? `${index}-${lastWrite.stepCount}`
              : String(index);

            return (
              <div
                key={cellKey}
                className="flex flex-col items-center shrink-0"
                data-tape-probe={i === 0 ? true : undefined}
              >
                <span className="mb-0.5 text-[10px] text-muted tabular-nums">
                  {index}
                </span>
                <span
                  className={
                    wroteHere
                      ? `${CELL_CLASSES} border-head-line bg-head font-bold motion-safe:animate-tape-write`
                      : isHead
                        ? `${CELL_CLASSES} border-head-line bg-head font-bold`
                        : `${CELL_CLASSES} border-line`
                  }
                  title={`index ${index}`}
                  aria-current={isHead ? "true" : undefined}
                >
                  {symbol || "_"}
                </span>
              </div>
            );
          })}
        </div>
        <div
          className="pointer-events-none mt-1 flex justify-center text-head-line"
          aria-hidden
        >
          ▲
        </div>
      </div>
    </div>
  );
}

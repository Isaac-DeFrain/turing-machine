import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { formatTapeSymbol } from "../tm/symbolDisplay";

interface TapeProps {
  head: number;
  renderWindow: (left: number, right: number) => string;
}

const CELL_CLASSES =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border font-mono";

const MIN_VISIBLE_CELLS = 3;
/** Cells kept rendered beyond each viewport edge. */
const OVERSCAN_CELLS = 10;
/** Cells added when the user scrolls near a rendered edge. */
const EXPAND_CHUNK_CELLS = 24;
/** Distance from a content edge (in cell widths) that triggers expansion. */
const EDGE_TRIGGER_CELLS = 3;
/** Cap DOM size; cells farthest from the anchor index are dropped. */
const MAX_RENDERED_CELLS = 160;

interface TapeLayout {
  visibleCount: number;
  cellSlot: number;
}

function measureTapeLayout(container: HTMLDivElement): TapeLayout {
  const width = container.clientWidth;
  const probe = container.querySelector<HTMLElement>("[data-tape-probe]");
  const cellWidth = probe?.offsetWidth ?? 40;
  const gap =
    probe && probe.nextElementSibling instanceof HTMLElement
      ? probe.nextElementSibling.offsetLeft -
        probe.offsetLeft -
        probe.offsetWidth
      : 6;

  const cellSlot = cellWidth + Math.max(0, gap);
  let visibleCount = Math.floor((width + gap) / cellSlot);
  if (visibleCount < MIN_VISIBLE_CELLS) {
    visibleCount = MIN_VISIBLE_CELLS;
  }

  if (visibleCount % 2 === 0) {
    visibleCount -= 1;
  }

  return { visibleCount, cellSlot };
}

function useTapeLayout(containerRef: RefObject<HTMLDivElement | null>) {
  const [layout, setLayout] = useState<TapeLayout>({
    visibleCount: 11,
    cellSlot: 46,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const measure = () => setLayout(measureTapeLayout(container));

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  return layout;
}

function padCellsAroundHead(visibleCount: number): number {
  return Math.ceil(visibleCount / 2) + OVERSCAN_CELLS;
}

function clampRenderedRange(
  left: number,
  right: number,
  anchorIndex: number,
): { left: number; right: number; trimLeftCells: number } {
  const span = right - left;
  if (span <= MAX_RENDERED_CELLS) {
    return { left, right, trimLeftCells: 0 };
  }

  const trim = span - MAX_RENDERED_CELLS;
  const anchorBias = Math.max(0, Math.min(span, anchorIndex - left));
  const trimLeft = Math.round(trim * (anchorBias / span));
  const nextLeft = left + trimLeft;
  const nextRight = right - (trim - trimLeft);

  return {
    left: nextLeft,
    right: nextRight,
    trimLeftCells: trimLeft,
  };
}

function rangeIncludingHead(
  head: number,
  pad: number,
  prev: { left: number; right: number },
): { left: number; right: number; trimLeftCells: number } {
  let { left, right } = prev;
  if (head - pad < left) {
    left = head - pad;
  }
  if (head + pad > right) {
    right = head + pad;
  }
  return clampRenderedRange(left, right, head);
}

function viewportAnchorIndex(
  container: HTMLDivElement,
  rangeLeft: number,
  cellSlot: number,
): number {
  return (
    rangeLeft +
    Math.round((container.scrollLeft + container.clientWidth / 2) / cellSlot)
  );
}

function applyRangeUpdate(
  scrollAdjustRef: RefObject<number>,
  cellSlot: number,
  next: { left: number; right: number; trimLeftCells: number },
): { left: number; right: number } {
  if (next.trimLeftCells > 0) {
    scrollAdjustRef.current -= next.trimLeftCells * cellSlot;
  }
  return { left: next.left, right: next.right };
}

function centerHeadColumn(
  container: HTMLDivElement,
  headColumn: HTMLDivElement,
): void {
  const containerRect = container.getBoundingClientRect();
  const columnRect = headColumn.getBoundingClientRect();
  const columnCenterInScroll =
    container.scrollLeft +
    (columnRect.left - containerRect.left) +
    columnRect.width / 2;
  const targetScroll = columnCenterInScroll - container.clientWidth / 2;
  const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
  container.scrollLeft = Math.max(0, Math.min(targetScroll, maxScroll));
}

function displayRangeIncludingHead(
  head: number,
  pad: number,
  range: { left: number; right: number },
): { left: number; right: number } {
  let { left, right } = range;
  if (head - pad < left) {
    left = head - pad;
  }
  if (head + pad > right) {
    right = head + pad;
  }
  return { left, right };
}

export function Tape({ head, renderWindow }: TapeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const headColumnRef = useRef<HTMLDivElement>(null);
  const scrollAdjustRef = useRef(0);
  const expandLockRef = useRef(false);
  const pendingHeadRecenterRef = useRef(head);

  const { visibleCount, cellSlot } = useTapeLayout(containerRef);
  const pad = padCellsAroundHead(visibleCount);

  const [range, setRange] = useState(() => ({
    left: head - pad,
    right: head + pad,
  }));

  useLayoutEffect(() => {
    pendingHeadRecenterRef.current = head;
    setRange((prev) => {
      const next = rangeIncludingHead(head, pad, prev);
      const applied = applyRangeUpdate(scrollAdjustRef, cellSlot, next);
      if (applied.left === prev.left && applied.right === prev.right) {
        return prev;
      }
      return applied;
    });
  }, [head, pad, cellSlot]);

  const displayRange = useMemo(
    () => displayRangeIncludingHead(head, pad, range),
    [head, pad, range.left, range.right],
  );
  const symbols = renderWindow(displayRange.left, displayRange.right);

  const expandTowardScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container || expandLockRef.current || cellSlot <= 0) {
      return;
    }

    const edgePx = EDGE_TRIGGER_CELLS * cellSlot;
    const nearLeft = container.scrollLeft < edgePx;
    const nearRight =
      container.scrollLeft + container.clientWidth >
      container.scrollWidth - edgePx;

    if (!nearLeft && !nearRight) {
      return;
    }

    expandLockRef.current = true;

    if (nearLeft) {
      scrollAdjustRef.current += EXPAND_CHUNK_CELLS * cellSlot;
      setRange((prev) => {
        const anchor = viewportAnchorIndex(container, prev.left, cellSlot);
        const next = clampRenderedRange(
          prev.left - EXPAND_CHUNK_CELLS,
          prev.right,
          anchor,
        );
        return applyRangeUpdate(scrollAdjustRef, cellSlot, next);
      });
      return;
    }

    setRange((prev) => {
      const anchor = viewportAnchorIndex(container, prev.left, cellSlot);
      const next = clampRenderedRange(
        prev.left,
        prev.right + EXPAND_CHUNK_CELLS,
        anchor,
      );
      return applyRangeUpdate(scrollAdjustRef, cellSlot, next);
    });
  }, [cellSlot]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const shouldRecenter = pendingHeadRecenterRef.current === head;
    const column = headColumnRef.current;

    if (shouldRecenter) {
      if (column) {
        scrollAdjustRef.current = 0;
        expandLockRef.current = true;
        centerHeadColumn(container, column);
        pendingHeadRecenterRef.current = 0;
        expandLockRef.current = false;
      }
      return;
    }

    if (scrollAdjustRef.current !== 0) {
      container.scrollLeft += scrollAdjustRef.current;
      scrollAdjustRef.current = 0;
    }
    expandLockRef.current = false;
  }, [head, range.left, range.right, displayRange.left, displayRange.right]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    container.addEventListener("scroll", expandTowardScroll, { passive: true });
    return () => container.removeEventListener("scroll", expandTowardScroll);
  }, [expandTowardScroll]);

  return (
    <div
      ref={containerRef}
      className="flex flex-nowrap gap-1.5 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-gutter:stable]"
      aria-label="Tape cells around head"
    >
      {symbols.split("").map((symbol, i) => {
        const index = displayRange.left + i;
        const isHead = index === head;

        return (
          <div
            key={index}
            ref={isHead ? headColumnRef : undefined}
            className="flex shrink-0 flex-col items-center"
            data-tape-probe={i === 0 ? true : undefined}
          >
            <span className="mb-0.5 text-[10px] text-muted tabular-nums">
              {index}
            </span>
            <span
              className={
                isHead
                  ? `${CELL_CLASSES} border-head-line bg-head font-bold`
                  : `${CELL_CLASSES} border-line`
              }
              title={`index ${index}`}
              aria-current={isHead ? "true" : undefined}
            >
              {formatTapeSymbol(symbol)}
            </span>
            <span
              className={`mt-1 text-[10px] leading-none text-head-line ${
                isHead ? "" : "invisible"
              }`}
              aria-hidden
            >
              ▲
            </span>
          </div>
        );
      })}
    </div>
  );
}

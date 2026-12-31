import { useEffect, useRef } from "react";

import { formatTapeSymbol } from "../tm/symbolDisplay";
import {
  DIAGRAM_HEAD_ID,
  diagramEdgeId,
  diagramStateId,
} from "../tm/diagramIds";
import {
  positionDiagramHeadTopCenter,
  queryDiagramById,
} from "../tm/diagramDom";

export interface DiagramLastEdge {
  from: string;
  read: string;
}

interface StateDiagramProps {
  svg: string | null;
  state: string;
  initialState: string;
  headSymbol: string;
  lastEdge: DiagramLastEdge | null;
  error: string | null;
}

function setDiagramHeadLabel(root: HTMLElement, headSymbol: string): void {
  const label = formatTapeSymbol(headSymbol);
  const headGroup = queryDiagramById(root, DIAGRAM_HEAD_ID);
  const text = headGroup?.querySelector("text");
  if (text) {
    text.textContent = label.length > 0 ? label : "\u00a0";
  }
}

function clearHighlightClasses(root: HTMLElement): void {
  for (const el of root.querySelectorAll(
    ".is-initial, .is-current, .is-last-edge",
  )) {
    el.classList.remove("is-initial", "is-current", "is-last-edge");
  }
}

function applyDiagramHighlights(
  root: HTMLElement,
  state: string,
  initialState: string,
  lastEdge: DiagramLastEdge | null,
  headSymbol: string,
): void {
  clearHighlightClasses(root);

  queryDiagramById(root, diagramStateId(initialState))?.classList.add(
    "is-initial",
  );

  queryDiagramById(root, diagramStateId(state))?.classList.add("is-current");

  if (lastEdge) {
    queryDiagramById(
      root,
      diagramEdgeId(lastEdge.from, lastEdge.read),
    )?.classList.add("is-last-edge");
  }

  setDiagramHeadLabel(root, headSymbol);
  positionDiagramHeadTopCenter(root);
}

export function StateDiagram({
  svg,
  state,
  initialState,
  headSymbol,
  lastEdge,
  error,
}: StateDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) {
      return;
    }

    if (!svg) {
      root.replaceChildren();
      return;
    }

    root.innerHTML = svg;
  }, [svg]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !svg) {
      return;
    }

    applyDiagramHighlights(root, state, initialState, lastEdge, headSymbol);
  }, [svg, state, initialState, lastEdge, headSymbol]);

  if (error) {
    return (
      <p className="text-sm text-error" role="alert">
        {error}
      </p>
    );
  }

  if (!svg) {
    return <p className="text-sm text-muted">Rendering transition diagram…</p>;
  }

  return (
    <div
      ref={containerRef}
      className="tm-diagram"
      aria-label="Transition diagram"
    />
  );
}

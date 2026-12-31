import { useEffect, useRef } from "react";

import { diagramEdgeId, diagramStateId } from "../tm/diagramIds";

export interface DiagramLastEdge {
  from: string;
  read: string;
}

interface StateDiagramProps {
  svg: string | null;
  state: string;
  initialState: string;
  lastEdge: DiagramLastEdge | null;
  error: string | null;
}

function clearHighlightClasses(root: HTMLElement): void {
  for (const el of root.querySelectorAll(
    ".is-initial, .is-current, .is-last-edge",
  )) {
    el.classList.remove("is-initial", "is-current", "is-last-edge");
  }
}

export function StateDiagram({
  svg,
  state,
  initialState,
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
    clearHighlightClasses(root);

    const initialNode = root.querySelector<SVGElement>(
      `#${CSS.escape(diagramStateId(initialState))}`,
    );
    initialNode?.classList.add("is-initial");

    const stateNode = root.querySelector<SVGElement>(
      `#${CSS.escape(diagramStateId(state))}`,
    );
    stateNode?.classList.add("is-current");

    if (lastEdge) {
      const edge = root.querySelector<SVGElement>(
        `#${CSS.escape(diagramEdgeId(lastEdge.from, lastEdge.read))}`,
      );
      edge?.classList.add("is-last-edge");
    }
  }, [svg, state, initialState, lastEdge]);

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

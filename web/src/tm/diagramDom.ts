import { DIAGRAM_HEAD_ID } from "./diagramIds";

/** Find a Graphviz SVG group by the stable DOT `id` (handles `:` in ids). */
export function queryDiagramById(
  root: ParentNode,
  id: string,
): SVGElement | null {
  return root.querySelector<SVGElement>(`[id="${id}"]`);
}

const HEAD_TOP_PADDING = 12;
const HEAD_POSITIONER_CLASS = "tm-head-positioner";

function svgDeltaToParentLocal(
  svg: SVGSVGElement,
  parent: SVGGraphicsElement,
  dx: number,
  dy: number,
): { x: number; y: number } {
  const inv = parent.getCTM()?.inverse();
  if (!inv) {
    return { x: dx, y: dy };
  }

  const origin = svg.createSVGPoint();
  const delta = svg.createSVGPoint();
  delta.x = dx;
  delta.y = dy;

  const localOrigin = origin.matrixTransform(inv);
  const localDelta = delta.matrixTransform(inv);
  return {
    x: localDelta.x - localOrigin.x,
    y: localDelta.y - localOrigin.y,
  };
}

/** Nudge the head-read box to the top-center of the diagram viewBox. */
export function positionDiagramHeadTopCenter(root: HTMLElement): void {
  const svg = root.querySelector("svg");
  const head = queryDiagramById(root, DIAGRAM_HEAD_ID);
  if (
    !(svg instanceof SVGSVGElement) ||
    !(head instanceof SVGGraphicsElement)
  ) {
    return;
  }

  const vb = svg.viewBox.baseVal;
  if (vb.width <= 0 || vb.height <= 0) {
    return;
  }

  const targetX = vb.x + vb.width / 2;
  const targetY = vb.y + HEAD_TOP_PADDING;
  const bbox = head.getBBox();
  const ctm = head.getCTM();

  if (!ctm) {
    return;
  }

  const sample = svg.createSVGPoint();
  sample.x = bbox.x + bbox.width / 2;
  sample.y = bbox.y;

  const current = sample.matrixTransform(ctm);
  const dx = targetX - current.x;
  const dy = targetY - current.y;

  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
    return;
  }

  let positioner: SVGGElement | null =
    head.parentElement instanceof SVGGElement &&
    head.parentElement.classList.contains(HEAD_POSITIONER_CLASS)
      ? head.parentElement
      : null;

  if (!positioner) {
    const wrapper = document.createElementNS("http://www.w3.org/2000/svg", "g");
    wrapper.setAttribute("class", HEAD_POSITIONER_CLASS);

    const parentNode = head.parentNode;
    if (!parentNode) {
      return;
    }

    parentNode.insertBefore(wrapper, head);
    wrapper.appendChild(head);
    positioner = wrapper;
  }

  const parent = positioner.parentElement;
  if (!(parent instanceof SVGGraphicsElement)) {
    positioner.setAttribute("transform", `translate(${dx},${dy})`);
    return;
  }

  const local = svgDeltaToParentLocal(svg, parent, dx, dy);
  positioner.setAttribute("transform", `translate(${local.x},${local.y})`);
}

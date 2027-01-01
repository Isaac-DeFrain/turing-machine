/** Find a Graphviz SVG group by the stable DOT `id` (handles `:` in ids). */
export function queryDiagramById(
  root: ParentNode,
  id: string,
): SVGElement | null {
  return root.querySelector<SVGElement>(`[id="${id}"]`);
}

export function diagramStateId(state: string): string {
  return `tm-state:${state}`;
}

export function diagramEdgeId(fromState: string, read: string): string {
  return `tm-edge:${fromState}:${read}`;
}

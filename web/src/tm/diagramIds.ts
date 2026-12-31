import { DEFAULT_BLANK_SYMBOL, DOT_BLANK_SYMBOL } from "../constants";

export const DIAGRAM_HEAD_ID = "tm-head";

export function diagramStateId(state: string): string {
  return `tm-state:${state}`;
}

/** Read symbol segment in `tm-edge:<state>:<read>` ids (matches Rust `sym_id_token`). */
export function diagramReadIdToken(read: string): string {
  if (read.length === 0 || read === DEFAULT_BLANK_SYMBOL) {
    return DOT_BLANK_SYMBOL;
  }

  return read;
}

export function diagramEdgeId(fromState: string, read: string): string {
  return `tm-edge:${fromState}:${diagramReadIdToken(read)}`;
}

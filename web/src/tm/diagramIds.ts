import { DEFAULT_BLANK_SYMBOL, DOT_BLANK_SYMBOL } from "../constants";

export const HEAD_PREFIX = "tm-head";
const STATE_PREFIX = "tm-state:";
const EDGE_PREFIX = "tm-edge:";

export function diagramStateId(state: string): string {
  return `${STATE_PREFIX}${state}`;
}

export function diagramEdgeId(fromState: string, read: string): string {
  return `${EDGE_PREFIX}${fromState}:${diagramReadIdToken(read)}`;
}

function diagramReadIdToken(read: string): string {
  if (read.length === 0 || read === DEFAULT_BLANK_SYMBOL) {
    return DOT_BLANK_SYMBOL;
  }

  return read;
}

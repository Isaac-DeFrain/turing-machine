import { DEFAULT_BLANK_SYMBOL } from "../constants";

export function formatTapeSymbol(symbol: string): string {
  if (symbol.length === 0 || symbol === DEFAULT_BLANK_SYMBOL) {
    return "";
  }

  return symbol;
}

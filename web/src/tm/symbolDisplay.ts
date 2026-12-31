import { DEFAULT_BLANK_SYMBOL } from "../constants";

export function formatTapeSymbol(symbol: string): string {
  if (symbol.length === 0 || symbol === DEFAULT_BLANK_SYMBOL) {
    return "";
  }

  return symbol;
}

export function tapeSymbolsEqual(a: string, b: string): boolean {
  const norm = (symbol: string): string =>
    symbol.length === 0 || symbol === DEFAULT_BLANK_SYMBOL
      ? DEFAULT_BLANK_SYMBOL
      : symbol;

  return norm(a) === norm(b);
}

export interface Snapshot {
  state: string;
  head: number;
  step_count: number;
  halted: boolean;
}

export type InitFormat = "yaml" | "json";

export type Direction = "L" | "R";

export interface AppliedStep {
  kind: "applied";
  head: string;
  write: string;
  direction: Direction;
  prev_state: number;
  next_state: number;
  head_before: number;
  head_after: number;
}

export interface HaltedStep {
  kind: "halted";
  state: number;
  head: number;
  symbol: string;
}

export type StepResult = AppliedStep | HaltedStep;

export interface HistoryEntry {
  step: AppliedStep;
  fromState: string;
  toState: string;
}

export interface SymbolStateRow {
  read: string;
  cells: (string | null)[];
}

export interface SymbolStateTable {
  states: string[];
  rows: SymbolStateRow[];
}

import type {
  AppliedStep,
  InitFormat,
  Snapshot,
  StepResult,
  SymbolStateTable,
} from "./types";
import { TRANSITION_CELL_SEPARATOR } from "../constants";

export function initFormatFromFilename(name: string): InitFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    return "yaml";
  }

  if (lower.endsWith(".json")) {
    return "json";
  }

  return null;
}

export function isRulesCsvFilename(name: string): boolean {
  return name.toLowerCase().endsWith(".csv");
}

export function isTmManifestFilename(name: string): boolean {
  return name.toLowerCase().endsWith(".tm");
}

export function formatWasmError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }

  return String(err);
}

export function parseSnapshot(json: string): Snapshot {
  return JSON.parse(json) as Snapshot;
}

export function parseStepResult(json: string): StepResult {
  return JSON.parse(json) as StepResult;
}

export function parseSymbolStateTable(json: string): SymbolStateTable {
  return JSON.parse(json) as SymbolStateTable;
}

/** Extracts `nextState` from a `write|dir|nextState` transition cell. */
export function transitionCellNextState(cell: string): string {
  const parts = cell.split(TRANSITION_CELL_SEPARATOR);
  return parts[parts.length - 1];
}

export function isAppliedStep(result: StepResult): result is AppliedStep {
  return result.kind === "applied";
}

import type { InitFormat } from "./types";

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

export function formatWasmError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }

  return String(err);
}

export function parseSnapshot(json: string) {
  return JSON.parse(json) as import("./types").Snapshot;
}

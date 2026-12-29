export interface Snapshot {
  state: string;
  head: number;
  step_count: number;
  halted: boolean;
}

export type InitFormat = "yaml" | "json";

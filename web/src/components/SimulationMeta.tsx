import { DOT_BLANK_SYMBOL } from "../constants";
import { formatTapeSymbol } from "../tm/symbolDisplay";
import type { HistoryEntry, Snapshot } from "../tm/types";

interface SimulationMetaProps {
  snapshot: Snapshot;
  headSymbol: string;
  historyCurrent: HistoryEntry | null;
}

interface MetaItemProps {
  label: string;
  value: string | number;
}

function MetaItem({ label, value }: MetaItemProps) {
  return (
    <div className="text-center">
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 text-lg tabular-nums">{value}</dd>
    </div>
  );
}

function formatLastMove(current: HistoryEntry | null): string {
  if (!current) {
    return "N/A";
  }

  return current.step.direction;
}

export function SimulationMeta({
  snapshot,
  headSymbol,
  historyCurrent,
}: SimulationMetaProps) {
  return (
    <dl className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-4 gap-y-3">
      <MetaItem label="State" value={snapshot.state} />
      <MetaItem label="Last move" value={formatLastMove(historyCurrent)} />
      <MetaItem label="Step count" value={snapshot.step_count} />
      <MetaItem label="Head index" value={snapshot.head} />
      <MetaItem
        label="Head reads"
        value={formatTapeSymbol(headSymbol) || DOT_BLANK_SYMBOL}
      />
    </dl>
  );
}

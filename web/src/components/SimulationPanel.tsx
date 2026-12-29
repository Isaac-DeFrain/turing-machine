import type { HistoryEntry, Snapshot, SymbolStateTable } from "../tm/types";

import { Button } from "./Button";
import { Panel } from "./Panel";
import { StepHistory } from "./StepHistory";
import { SymbolStateTableView } from "./SymbolStateTableView";
import { Tape } from "./Tape";

interface SimulationPanelProps {
  snapshot: Snapshot;
  symbolStateTable: SymbolStateTable;
  headSymbol: string;
  historyEntries: HistoryEntry[];
  historyCurrent: HistoryEntry | null;
  canStepBack: boolean;
  renderWindow: (left: number, right: number) => string;
  onStep: () => void;
  onStepBack: () => void;
  onReset: () => void;
  onRewindTo: (entryCount: number) => void;
}

interface MetaItemProps {
  label: string;
  value: string | number;
}

function MetaItem({ label, value }: MetaItemProps) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 text-lg tabular-nums">{value}</dd>
    </div>
  );
}

function formatLastMove(current: HistoryEntry | null): string {
  if (!current) {
    return "—";
  }
  return current.step.direction === "L" ? "← L" : "R →";
}

export function SimulationPanel({
  snapshot,
  symbolStateTable,
  headSymbol,
  historyEntries,
  historyCurrent,
  canStepBack,
  renderWindow,
  onStep,
  onStepBack,
  onReset,
  onRewindTo,
}: SimulationPanelProps) {
  const lastWrite =
    historyCurrent !== null
      ? {
          index: historyCurrent.step.head_before,
          stepCount: snapshot.step_count,
        }
      : undefined;

  return (
    <Panel headingId="sim-heading" title="Simulation">
      {snapshot.halted && (
        <p className="mb-4 rounded-md bg-halted/18 px-3 py-2 font-semibold text-halted">
          Halted
        </p>
      )}

      <dl className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-4 gap-y-3">
        <MetaItem label="State" value={snapshot.state} />
        <MetaItem label="Step count" value={snapshot.step_count} />
        <MetaItem label="Head index" value={snapshot.head} />
        <MetaItem label="Last move" value={formatLastMove(historyCurrent)} />
      </dl>

      <Tape
        head={snapshot.head}
        renderWindow={renderWindow}
        lastWrite={lastWrite}
      />

      <SymbolStateTableView
        table={symbolStateTable}
        state={snapshot.state}
        headSymbol={headSymbol}
        halted={snapshot.halted}
        current={historyCurrent}
      />

      <div
        className="mt-5 flex flex-wrap gap-2"
        role="group"
        aria-label="Simulation controls"
      >
        <Button disabled={snapshot.halted} onClick={onStep}>
          Step
        </Button>
        <Button
          disabled={!canStepBack}
          variant="secondary"
          onClick={onStepBack}
        >
          Step back
        </Button>
        <Button variant="secondary" onClick={onReset}>
          Reset
        </Button>
      </div>

      <StepHistory entries={historyEntries} onRewindTo={onRewindTo} />
    </Panel>
  );
}

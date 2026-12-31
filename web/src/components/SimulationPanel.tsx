import { useStateDiagram } from "../hooks/useStateDiagram";
import type { HistoryEntry, Snapshot, SymbolStateTable } from "../tm/types";

import { Button } from "./Button";
import { CollapsibleSection } from "./CollapsibleSection";
import { Panel } from "./Panel";
import { StateDiagram } from "./StateDiagram";
import { StepHistory } from "./StepHistory";
import { SymbolStateTableView } from "./SymbolStateTableView";
import { Tape } from "./Tape";

interface SimulationPanelProps {
  snapshot: Snapshot;
  symbolStateTable: SymbolStateTable;
  headSymbol: string;
  historyEntries: HistoryEntry[];
  historyCurrent: HistoryEntry | null;
  diagramDot: string | null;
  canRewind: boolean;
  renderWindow: (left: number, right: number) => string;
  onStep: () => void;
  onRewind: () => void;
  onReset: () => void;
  onRewindTo: (entryCount: number) => void;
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
  diagramDot,
  canRewind,
  renderWindow,
  onStep,
  onRewind,
  onReset,
  onRewindTo,
}: SimulationPanelProps) {
  const { svg: diagramSvg, error: diagramError } = useStateDiagram(diagramDot);

  const lastDiagramEdge =
    historyCurrent === null
      ? null
      : {
          from: historyCurrent.fromState,
          read: historyCurrent.step.head,
        };

  return (
    <Panel headingId="sim-heading" title="Simulation">
      {snapshot.halted && (
        <p className="mb-4 rounded-md bg-halted/18 px-3 py-2 font-semibold text-halted">
          Halt
        </p>
      )}

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Simulation controls"
      >
        <Button disabled={snapshot.halted} onClick={onStep}>
          Step
        </Button>
        <Button disabled={!canRewind} variant="secondary" onClick={onRewind}>
          Rewind
        </Button>
        <Button variant="secondary" onClick={onReset}>
          Reset
        </Button>
      </div>

      <dl className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-4 gap-y-3">
        <MetaItem label="State" value={snapshot.state} />
        <MetaItem label="Last move" value={formatLastMove(historyCurrent)} />
        <MetaItem label="Step count" value={snapshot.step_count} />
        <MetaItem label="Head index" value={snapshot.head} />
      </dl>

      <CollapsibleSection title="Tape">
        <Tape head={snapshot.head} renderWindow={renderWindow} />
      </CollapsibleSection>

      <CollapsibleSection title="Symbol state table">
        <SymbolStateTableView
          table={symbolStateTable}
          state={snapshot.state}
          headSymbol={headSymbol}
          halted={snapshot.halted}
        />
      </CollapsibleSection>

      <CollapsibleSection title="State diagram">
        <StateDiagram
          svg={diagramSvg}
          error={diagramError}
          state={snapshot.state}
          lastEdge={lastDiagramEdge}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Step history" defaultOpen={false}>
        <StepHistory entries={historyEntries} onRewindTo={onRewindTo} />
      </CollapsibleSection>
    </Panel>
  );
}

import { useStateDiagram } from "../hooks/useStateDiagram";
import type { HistoryEntry, Snapshot, SymbolStateTable } from "../tm/types";

import { Button } from "./Button";
import { HaltBanner } from "./HaltBanner";
import { CollapsibleSection } from "./CollapsibleSection";
import { Panel } from "./Panel";
import { SimulationMeta } from "./SimulationMeta";
import { StateDiagram } from "./StateDiagram";
import { StepHistory } from "./StepHistory";
import { SymbolStateTableView } from "./SymbolStateTableView";
import { Tape } from "./Tape";

interface SimulationPanelProps {
  error?: string | null;
  snapshot: Snapshot;
  symbolStateTable: SymbolStateTable;
  headSymbol: string;
  historyEntries: HistoryEntry[];
  historyCurrent: HistoryEntry | null;
  diagramDot: string | null;
  diagramInitialState: string;
  canRewind: boolean;
  renderWindow: (left: number, right: number) => string;
  onStep: () => void;
  onRewind: () => void;
  onReset: () => void;
  onRewindTo: (entryCount: number) => void;
}

export function SimulationPanel({
  error,
  snapshot,
  symbolStateTable,
  headSymbol,
  historyEntries,
  historyCurrent,
  diagramDot,
  diagramInitialState,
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
      {error && (
        <p className="mb-3 font-medium text-error" role="alert">
          {error}
        </p>
      )}
      {snapshot.halted && <HaltBanner />}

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

      <SimulationMeta
        snapshot={snapshot}
        headSymbol={headSymbol}
        historyCurrent={historyCurrent}
      />

      <CollapsibleSection title="Tape">
        <Tape head={snapshot.head} renderWindow={renderWindow} />
      </CollapsibleSection>

      <CollapsibleSection title="Transition diagram">
        <StateDiagram
          svg={diagramSvg}
          error={diagramError}
          state={snapshot.state}
          initialState={diagramInitialState}
          headSymbol={headSymbol}
          lastEdge={lastDiagramEdge}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Symbol state table" defaultOpen={false}>
        <SymbolStateTableView
          table={symbolStateTable}
          state={snapshot.state}
          headSymbol={headSymbol}
          halted={snapshot.halted}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Step history" defaultOpen={false}>
        <StepHistory entries={historyEntries} onRewindTo={onRewindTo} />
      </CollapsibleSection>
    </Panel>
  );
}

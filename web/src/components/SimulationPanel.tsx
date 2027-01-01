import { useStateDiagram } from "../hooks/useStateDiagram";
import type { HistoryEntry, Snapshot, SymbolStateTable } from "../tm/types";

import { CollapsibleSection } from "./CollapsibleSection";
import { Panel } from "./Panel";
import { PanelAlert } from "./PanelAlert";
import { SimulationActivityBanner } from "./SimulationActivityBanner";
import { SimulationControls } from "./SimulationControls";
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
  canStep: boolean;
  playing: boolean;
  unwinding: boolean;
  activityFlashLabel: string | null;
  activityFlashVisible: boolean;
  activityFlashPulse: number;
  activityFlashFadeMs: number;
  renderWindow: (left: number, right: number) => string;
  onStep: () => void;
  onPlayPause: () => void;
  onUnwindPause: () => void;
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
  canStep,
  playing,
  unwinding,
  activityFlashLabel,
  activityFlashVisible,
  activityFlashPulse,
  activityFlashFadeMs,
  renderWindow,
  onStep,
  onPlayPause,
  onUnwindPause,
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
    <Panel
      headingId="sim-heading"
      title="Simulation"
      headerCenter={
        <SimulationActivityBanner
          inline
          playing={playing}
          unwinding={unwinding}
          halted={snapshot.halted}
          flashLabel={activityFlashLabel}
          flashVisible={activityFlashVisible}
          flashPulse={activityFlashPulse}
          fadeMs={activityFlashFadeMs}
        />
      }
    >
      {error ? <PanelAlert message={error} /> : null}

      <SimulationControls
        className="mt-5 border-t border-line pt-5"
        canStep={canStep}
        canRewind={canRewind}
        playing={playing}
        unwinding={unwinding}
        onStep={onStep}
        onPlayPause={onPlayPause}
        onUnwindPause={onUnwindPause}
        onRewind={onRewind}
        onReset={onReset}
      />

      <SimulationMeta
        className="mt-5 border-t border-line pt-5"
        snapshot={snapshot}
        headSymbol={headSymbol}
        historyCurrent={historyCurrent}
      />

      <CollapsibleSection title="Tape">
        <Tape head={snapshot.head} renderWindow={renderWindow} />
      </CollapsibleSection>

      <CollapsibleSection title="Diagram">
        <StateDiagram
          svg={diagramSvg}
          error={diagramError}
          state={snapshot.state}
          initialState={diagramInitialState}
          headSymbol={headSymbol}
          lastEdge={lastDiagramEdge}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Table" defaultOpen={false}>
        <SymbolStateTableView
          table={symbolStateTable}
          state={snapshot.state}
          headSymbol={headSymbol}
          halted={snapshot.halted}
        />
      </CollapsibleSection>

      <CollapsibleSection title="History" defaultOpen={false}>
        <StepHistory entries={historyEntries} onRewindTo={onRewindTo} />
      </CollapsibleSection>
    </Panel>
  );
}

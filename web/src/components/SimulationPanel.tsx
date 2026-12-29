import type { Snapshot } from "../tm/types";

import { Tape } from "./Tape";

interface SimulationPanelProps {
  snapshot: Snapshot;
  tapeLeft: number;
  tapeSymbols: string;
  onStep: () => void;
  onReset: () => void;
}

export function SimulationPanel({
  snapshot,
  tapeLeft,
  tapeSymbols,
  onStep,
  onReset,
}: SimulationPanelProps) {
  return (
    <section className="panel sim-panel" aria-labelledby="sim-heading">
      <h2 id="sim-heading">Simulation</h2>
      {snapshot.halted && <p className="halted-banner">Halted</p>}

      <dl className="meta">
        <div>
          <dt>State</dt>
          <dd>{snapshot.state}</dd>
        </div>
        <div>
          <dt>Step count</dt>
          <dd>{snapshot.step_count}</dd>
        </div>
        <div>
          <dt>Head index</dt>
          <dd>{snapshot.head}</dd>
        </div>
      </dl>

      <Tape left={tapeLeft} head={snapshot.head} symbols={tapeSymbols} />

      <div className="controls" role="group" aria-label="Simulation controls">
        <button type="button" disabled={snapshot.halted} onClick={onStep}>
          Step
        </button>
        <button type="button" className="secondary" onClick={onReset}>
          Reset
        </button>
      </div>
    </section>
  );
}
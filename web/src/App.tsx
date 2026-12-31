import { Banner } from "./components/Banner";
import { LoadPanel } from "./components/LoadPanel";
import { SimulationPanel } from "./components/SimulationPanel";
import { useMachineLoad } from "./hooks/useMachineLoad";
import { useMachineSimulation } from "./hooks/useMachineSimulation";
import { useSimulationKeyboard } from "./hooks/useSimulationKeyboard";
import { useWasmBoot } from "./hooks/useWasmBoot";

export function App() {
  const { ready: wasmReady, bootError } = useWasmBoot();
  const simulation = useMachineSimulation();
  const load = useMachineLoad({
    wasmReady,
    bindMachine: simulation.bindMachine,
    clearSimulationView: simulation.clearViewState,
  });

  useSimulationKeyboard({
    active: simulation.active,
    canStep: simulation.canStep,
    canRewind: simulation.active && simulation.canRewind,
    onStep: simulation.handleStep,
    onRewind: simulation.handleRewind,
  });

  return (
    <div className="mx-auto max-w-[52rem] px-4 pt-6 pb-12">
      <Banner />
      <LoadPanel
        wasmReady={wasmReady}
        bootError={bootError}
        error={load.loadError}
        canInitialize={load.canInitialize}
        exampleEnabled={wasmReady && !bootError}
        loadTmBundle={load.loadTmBundle}
        onRulesFile={load.onRulesFile}
        onInitFile={load.onInitFile}
        onInitFileError={load.onInitFileError}
        onTmBundleLoaded={load.onTmBundleLoaded}
        onLoadExample={load.loadExample}
        loadFromFiles={load.loadFromFiles}
      />
      {simulation.active &&
        simulation.snapshot &&
        simulation.symbolStateTable && (
          <SimulationPanel
            error={simulation.simulationError}
            snapshot={simulation.snapshot}
            symbolStateTable={simulation.symbolStateTable}
            headSymbol={simulation.headSymbol}
            historyEntries={simulation.historyEntries}
            historyCurrent={simulation.historyCurrent}
            diagramDot={simulation.diagramDot}
            diagramInitialState={simulation.diagramInitialState}
            canRewind={simulation.canRewind}
            renderWindow={simulation.renderWindow}
            onStep={simulation.handleStep}
            onRewind={simulation.handleRewind}
            onReset={simulation.handleReset}
            onRewindTo={simulation.handleRewindTo}
          />
        )}
    </div>
  );
}

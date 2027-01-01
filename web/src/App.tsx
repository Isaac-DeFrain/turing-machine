import { useCallback, useState } from "react";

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
  const [loadPanelOpen, setLoadPanelOpen] = useState(true);
  const collapseLoadPanel = useCallback(() => {
    setLoadPanelOpen(false);
  }, []);
  const load = useMachineLoad({
    wasmReady,
    bindMachine: simulation.bindMachine,
    clearSimulationView: simulation.clearViewState,
    onMachineLoaded: collapseLoadPanel,
  });

  useSimulationKeyboard({
    active: simulation.active,
    canStep: simulation.canStep,
    canRewind: simulation.active && simulation.canRewind,
    playing: simulation.playing,
    unwinding: simulation.unwinding,
    onStep: () => simulation.handleStep(),
    onRewind: () => simulation.handleRewind(),
    onPlayPause: simulation.handlePlayPause,
    onUnwindPlayPause: simulation.handleUnwindPlayPause,
  });

  return (
    <div className="mx-auto max-w-[52rem] px-4 pt-6 pb-12">
      <Banner />
      <LoadPanel
        open={loadPanelOpen}
        onOpenChange={setLoadPanelOpen}
        simulating={simulation.active}
        wasmReady={wasmReady}
        bootError={bootError}
        error={load.loadError}
        canInitializeTm={load.canInitializeTm}
        canInitializePair={load.canInitializePair}
        exampleEnabled={wasmReady && !bootError}
        loadTmBundle={load.loadTmBundle}
        onRulesFile={load.onRulesFile}
        onInitFile={load.onInitFile}
        onInitFileError={load.onInitFileError}
        onTmBundleLoaded={load.onTmBundleLoaded}
        onLoadExample={load.loadExample}
        onInitializeTm={load.loadFromTmBundle}
        onInitializePair={load.loadFromPair}
        pairFileInputsKey={load.pairFileInputsKey}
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
            canStep={simulation.canStep}
            playing={simulation.playing}
            unwinding={simulation.unwinding}
            activityFlashLabel={simulation.activityFlashLabel}
            activityFlashVisible={simulation.activityFlashVisible}
            activityFlashPulse={simulation.activityFlashPulse}
            activityFlashFadeMs={simulation.activityFlashFadeMs}
            renderWindow={simulation.renderWindow}
            onStep={() => simulation.handleStep()}
            onPlayPause={simulation.handlePlayPause}
            onUnwindPause={simulation.handleUnwindPlayPause}
            onRewind={() => simulation.handleRewind()}
            onReset={simulation.handleReset}
            onRewindTo={simulation.handleRewindTo}
          />
        )}
    </div>
  );
}

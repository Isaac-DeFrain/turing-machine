import { useCallback, useEffect, useRef, useState } from "react";

import { WasmMachine } from "../pkg/tm_wasm.js";

import { Banner } from "./components/Banner";
import { LoadPanel } from "./components/LoadPanel";
import { SimulationPanel } from "./components/SimulationPanel";
import { useSimulationKeyboard } from "./hooks/useSimulationKeyboard";
import { useStepHistory } from "./hooks/useStepHistory";
import { useWasmBoot } from "./hooks/useWasmBoot";
import {
  formatWasmError,
  isAppliedStep,
  parseSnapshot,
  parseStepResult,
  parseSymbolStateTable,
} from "./tm/format";
import { bundledExampleById } from "./tm/bundledExamples";
import {
  augmentTmFiles,
  canLoadMachine,
  mergeFileIntoMap,
  resolveLoadMode,
} from "./tm/tmLoad";
import type { InitFormat, Snapshot, SymbolStateTable } from "./tm/types";

export function App() {
  const { ready: wasmReady, bootError } = useWasmBoot();
  const { entries, current, push, pop, clear, rewindTo } = useStepHistory();

  const machineRef = useRef<WasmMachine | null>(null);
  const [rulesText, setRulesText] = useState("");
  const [initText, setInitText] = useState("");
  const [initFormat, setInitFormat] = useState<InitFormat>("yaml");
  const [tmManifest, setTmManifest] = useState("");
  const [tmManifestPath, setTmManifestPath] = useState("");
  const [tmFiles, setTmFiles] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [symbolStateTable, setSymbolStateTable] =
    useState<SymbolStateTable | null>(null);
  const [headSymbol, setHeadSymbol] = useState("");
  const [renderTick, setRenderTick] = useState(0);
  const [diagramDot, setDiagramDot] = useState<string | null>(null);
  const [diagramInitialState, setDiagramInitialState] = useState("");

  const refreshFromMachine = useCallback((machine: WasmMachine) => {
    const snap = parseSnapshot(machine.snapshot());
    setSnapshot(snap);
    setHeadSymbol(machine.tape_render(snap.head, snap.head));
    setRenderTick((n) => n + 1);
  }, []);

  const loadSymbolStateTable = useCallback((machine: WasmMachine) => {
    setSymbolStateTable(parseSymbolStateTable(machine.symbol_state_table()));
  }, []);

  const loadDiagramDot = useCallback((machine: WasmMachine) => {
    setDiagramDot(machine.dotWithIds());
  }, []);

  const bindMachine = useCallback(
    (machine: WasmMachine) => {
      machineRef.current = machine;
      clear();
      loadSymbolStateTable(machine);
      loadDiagramDot(machine);
      setDiagramInitialState(parseSnapshot(machine.snapshot()).state);
      refreshFromMachine(machine);
    },
    [clear, loadSymbolStateTable, loadDiagramDot, refreshFromMachine],
  );

  const initMachine = useCallback(() => {
    setError(null);
    try {
      machineRef.current?.free();
      const mode = resolveLoadMode(rulesText, initText, tmManifest, tmFiles);
      if (!mode) {
        setError("Choose a manifest (.tm), or both rules and init files.");
        return;
      }

      const machine =
        mode === "pair"
          ? new WasmMachine(rulesText, initText, initFormat)
          : WasmMachine.fromTm(
              tmManifest,
              tmManifestPath,
              JSON.stringify(
                augmentTmFiles(
                  tmManifest,
                  tmManifestPath,
                  tmFiles,
                  rulesText,
                  initText,
                ),
              ),
            );
      bindMachine(machine);
    } catch (err) {
      machineRef.current = null;
      setSnapshot(null);
      setSymbolStateTable(null);
      setDiagramDot(null);
      setDiagramInitialState("");
      setError(formatWasmError(err));
    }
  }, [
    rulesText,
    initText,
    initFormat,
    tmManifest,
    tmManifestPath,
    tmFiles,
    bindMachine,
  ]);

  useEffect(() => {
    return () => {
      machineRef.current?.free();
      machineRef.current = null;
    };
  }, []);

  const loadExampleAndInit = useCallback(
    (exampleId: string) => {
      const example = bundledExampleById(exampleId);
      if (!example) {
        setError(`Unknown example: ${exampleId}`);
        return;
      }

      setRulesText(example.rules);
      setInitText(example.init);
      setInitFormat(example.initFormat);
      setTmManifest("");
      setTmManifestPath("");
      setTmFiles({});
      setError(null);

      try {
        machineRef.current?.free();
        const machine = new WasmMachine(
          example.rules,
          example.init,
          example.initFormat,
        );
        bindMachine(machine);
      } catch (err) {
        machineRef.current = null;
        setSnapshot(null);
        setSymbolStateTable(null);
        setDiagramDot(null);
        setDiagramInitialState("");
        setError(formatWasmError(err));
      }
    },
    [bindMachine],
  );

  const renderWindow = useCallback(
    (left: number, right: number): string => {
      void renderTick;
      const machine = machineRef.current;
      if (!machine) {
        return "";
      }

      return machine.tape_render(left, right);
    },
    [renderTick],
  );

  const handleStep = useCallback(() => {
    const machine = machineRef.current;
    if (!machine || !snapshot) {
      return;
    }

    const fromState = snapshot.state;
    try {
      const result = parseStepResult(machine.step());
      setError(null);
      refreshFromMachine(machine);

      const after = parseSnapshot(machine.snapshot());
      if (isAppliedStep(result)) {
        push({
          step: result,
          fromState,
          toState: after.state,
        });
      }
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [snapshot, push, refreshFromMachine]);

  const handleRewind = useCallback(() => {
    const machine = machineRef.current;
    const last = entries[entries.length - 1];
    if (!machine || !last) {
      return;
    }

    try {
      machine.undo(JSON.stringify(last.step));
      pop();
      setError(null);
      refreshFromMachine(machine);
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [entries, pop, refreshFromMachine]);

  const handleRewindTo = useCallback(
    (targetCount: number) => {
      const machine = machineRef.current;
      if (!machine || targetCount >= entries.length) {
        return;
      }

      try {
        const toUndo = entries.slice(targetCount);
        for (let i = toUndo.length - 1; i >= 0; i -= 1) {
          machine.undo(JSON.stringify(toUndo[i].step));
        }

        rewindTo(targetCount);
        setError(null);
        refreshFromMachine(machine);
      } catch (err) {
        setError(formatWasmError(err));
      }
    },
    [entries, rewindTo, refreshFromMachine],
  );

  const handleReset = useCallback(() => {
    const machine = machineRef.current;
    if (!machine) {
      return;
    }

    try {
      machine.reset();
      clear();
      setError(null);
      loadDiagramDot(machine);
      refreshFromMachine(machine);
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [clear, loadDiagramDot, refreshFromMachine]);

  const canInitialize =
    wasmReady && canLoadMachine(rulesText, initText, tmManifest, tmFiles);

  const simulationActive = snapshot !== null && symbolStateTable !== null;

  useSimulationKeyboard({
    active: simulationActive,
    canStep: Boolean(snapshot && !snapshot.halted),
    canRewind: simulationActive && entries.length > 0,
    onStep: handleStep,
    onRewind: handleRewind,
  });

  return (
    <div className="mx-auto max-w-[52rem] px-4 pt-6 pb-12">
      <Banner />
      <LoadPanel
        wasmReady={wasmReady}
        bootError={bootError}
        error={error}
        canInitialize={canInitialize}
        exampleEnabled={wasmReady && !bootError}
        onRulesFile={(text, path) => {
          setRulesText(text);
          setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
          setError(null);
        }}
        onInitFile={(text, format, path) => {
          setInitText(text);
          setInitFormat(format);
          setTmFiles((prev) => mergeFileIntoMap(prev, path, text));
          setError(null);
        }}
        onInitFileError={setError}
        onTmManifestFile={(text, path) => {
          setRulesText("");
          setInitText("");
          setTmManifest(text);
          setTmManifestPath(path);
          setError(null);
        }}
        onTmCompanionFiles={(files) => {
          setTmFiles(files);
          setError(null);
        }}
        onLoadExample={loadExampleAndInit}
        onInitialize={initMachine}
      />
      {snapshot && symbolStateTable && (
        <SimulationPanel
          snapshot={snapshot}
          symbolStateTable={symbolStateTable}
          headSymbol={headSymbol}
          historyEntries={entries}
          historyCurrent={current}
          diagramDot={diagramDot}
          diagramInitialState={diagramInitialState}
          canRewind={entries.length > 0}
          renderWindow={renderWindow}
          onStep={handleStep}
          onRewind={handleRewind}
          onReset={handleReset}
          onRewindTo={handleRewindTo}
        />
      )}
    </div>
  );
}

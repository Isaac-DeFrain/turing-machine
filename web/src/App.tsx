import { useCallback, useEffect, useRef, useState } from "react";

import { WasmMachine } from "../pkg/tm_wasm.js";

import binaryAddRules from "../../examples/binary_add/rules.csv?raw";
import binaryAddInit from "../../examples/binary_add/init.yaml?raw";

import { Banner } from "./components/Banner";
import { LoadPanel } from "./components/LoadPanel";
import { SimulationPanel } from "./components/SimulationPanel";
import { useStepHistory } from "./hooks/useStepHistory";
import { useWasmBoot } from "./hooks/useWasmBoot";
import {
  formatWasmError,
  isAppliedStep,
  parseSnapshot,
  parseStepResult,
  parseSymbolStateTable,
} from "./tm/format";
import type { InitFormat, Snapshot, SymbolStateTable } from "./tm/types";

function headSymbolFromMachine(machine: WasmMachine, head: number): string {
  const s = machine.tape_render(head, head);
  return s.length > 0 ? s : "_";
}

export function App() {
  const { ready: wasmReady, bootError } = useWasmBoot();
  const { entries, current, push, pop, clear, rewindTo } = useStepHistory();

  const machineRef = useRef<WasmMachine | null>(null);
  const [rulesText, setRulesText] = useState("");
  const [initText, setInitText] = useState("");
  const [initFormat, setInitFormat] = useState<InitFormat>("yaml");
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [symbolStateTable, setSymbolStateTable] =
    useState<SymbolStateTable | null>(null);
  const [headSymbol, setHeadSymbol] = useState("");
  const [renderTick, setRenderTick] = useState(0);

  const refreshFromMachine = useCallback((machine: WasmMachine) => {
    const snap = parseSnapshot(machine.snapshot());
    setSnapshot(snap);
    setHeadSymbol(headSymbolFromMachine(machine, snap.head));
    setRenderTick((n) => n + 1);
  }, []);

  const loadSymbolStateTable = useCallback((machine: WasmMachine) => {
    setSymbolStateTable(parseSymbolStateTable(machine.symbol_state_table()));
  }, []);

  const bindMachine = useCallback(
    (machine: WasmMachine) => {
      machineRef.current = machine;
      clear();
      loadSymbolStateTable(machine);
      refreshFromMachine(machine);
    },
    [clear, loadSymbolStateTable, refreshFromMachine],
  );

  const initMachine = useCallback(() => {
    setError(null);
    try {
      machineRef.current?.free();
      const machine = new WasmMachine(rulesText, initText, initFormat);
      bindMachine(machine);
    } catch (err) {
      machineRef.current = null;
      setSnapshot(null);
      setSymbolStateTable(null);
      setError(formatWasmError(err));
    }
  }, [rulesText, initText, initFormat, bindMachine]);

  useEffect(() => {
    return () => {
      machineRef.current?.free();
      machineRef.current = null;
    };
  }, []);

  const loadExampleAndInit = useCallback(() => {
    setRulesText(binaryAddRules);
    setInitText(binaryAddInit);
    setInitFormat("yaml");
    setError(null);
    try {
      machineRef.current?.free();
      const machine = new WasmMachine(binaryAddRules, binaryAddInit, "yaml");
      bindMachine(machine);
    } catch (err) {
      machineRef.current = null;
      setSnapshot(null);
      setSymbolStateTable(null);
      setError(formatWasmError(err));
    }
  }, [bindMachine]);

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

  const handleStepBack = useCallback(() => {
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
      refreshFromMachine(machine);
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [clear, refreshFromMachine]);

  const canInitialize =
    wasmReady && rulesText.length > 0 && initText.length > 0;

  return (
    <div className="mx-auto max-w-[52rem] px-4 pt-6 pb-12">
      <Banner />
      <LoadPanel
        wasmReady={wasmReady}
        bootError={bootError}
        error={error}
        canInitialize={canInitialize}
        exampleEnabled={wasmReady && !bootError}
        onRulesFile={(text) => {
          setRulesText(text);
          setError(null);
        }}
        onInitFile={(text, format) => {
          setInitText(text);
          setInitFormat(format);
          setError(null);
        }}
        onInitFileError={setError}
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
          canStepBack={entries.length > 0}
          renderWindow={renderWindow}
          onStep={handleStep}
          onStepBack={handleStepBack}
          onReset={handleReset}
          onRewindTo={handleRewindTo}
        />
      )}
    </div>
  );
}

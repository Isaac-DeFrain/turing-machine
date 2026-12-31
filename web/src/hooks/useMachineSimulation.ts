import { useCallback, useEffect, useRef, useState } from "react";

import { WasmMachine } from "../../pkg/tm_wasm.js";

import {
  formatWasmError,
  isAppliedStep,
  parseSnapshot,
  parseStepResult,
  parseSymbolStateTable,
} from "../tm/format";
import type { Snapshot, SymbolStateTable } from "../tm/types";

import { useStepHistory } from "./useStepHistory";

export function useMachineSimulation() {
  const machineRef = useRef<WasmMachine | null>(null);
  const { entries, current, push, pop, clear, rewindTo } = useStepHistory();

  const [simulationError, setSimulationError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [symbolStateTable, setSymbolStateTable] =
    useState<SymbolStateTable | null>(null);
  const [headSymbol, setHeadSymbol] = useState("");
  const [renderTick, setRenderTick] = useState(0);
  const [diagramDot, setDiagramDot] = useState<string | null>(null);
  const [diagramInitialState, setDiagramInitialState] = useState("");

  const disposeMachine = useCallback(() => {
    machineRef.current?.free();
    machineRef.current = null;
  }, []);

  const clearViewState = useCallback(() => {
    disposeMachine();
    setSnapshot(null);
    setSymbolStateTable(null);
    setDiagramDot(null);
    setDiagramInitialState("");
    setHeadSymbol("");
  }, [disposeMachine]);

  const refreshFromMachine = useCallback((machine: WasmMachine) => {
    const snap = parseSnapshot(machine.snapshot());
    setSnapshot(snap);
    setHeadSymbol(machine.tape_render(snap.head, snap.head));
    setRenderTick((n) => n + 1);
  }, []);

  const bindMachine = useCallback(
    (machine: WasmMachine) => {
      disposeMachine();
      machineRef.current = machine;
      clear();
      setSimulationError(null);
      setSymbolStateTable(parseSymbolStateTable(machine.symbol_state_table()));
      setDiagramDot(machine.dotWithIds());
      setDiagramInitialState(parseSnapshot(machine.snapshot()).state);
      refreshFromMachine(machine);
    },
    [clear, disposeMachine, refreshFromMachine],
  );

  useEffect(() => {
    return () => {
      disposeMachine();
    };
  }, [disposeMachine]);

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
      setSimulationError(null);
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
      setSimulationError(formatWasmError(err));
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
      setSimulationError(null);
      refreshFromMachine(machine);
    } catch (err) {
      setSimulationError(formatWasmError(err));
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
        setSimulationError(null);
        refreshFromMachine(machine);
      } catch (err) {
        setSimulationError(formatWasmError(err));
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
      setSimulationError(null);
      setDiagramDot(machine.dotWithIds());
      refreshFromMachine(machine);
    } catch (err) {
      setSimulationError(formatWasmError(err));
    }
  }, [clear, refreshFromMachine]);

  const active = snapshot !== null && symbolStateTable !== null;
  return {
    active,
    simulationError,
    snapshot,
    symbolStateTable,
    headSymbol,
    historyEntries: entries,
    historyCurrent: current,
    diagramDot,
    diagramInitialState,
    canRewind: entries.length > 0,
    canStep: Boolean(snapshot && !snapshot.halted),
    renderWindow,
    bindMachine,
    clearViewState,
    handleStep,
    handleRewind,
    handleReset,
    handleRewindTo,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";

import { WasmMachine } from "../../pkg/tm_wasm.js";

import { STEPS_PER_SEC } from "../constants";
import {
  formatWasmError,
  isAppliedStep,
  parseSnapshot,
  parseStepResult,
  parseSymbolStateTable,
} from "../tm/format";
import type { Snapshot, SymbolStateTable } from "../tm/types";

import { useActivityFlash } from "./useActivityFlash";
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
  const [playing, setPlaying] = useState(false);
  const [unwinding, setUnwinding] = useState(false);
  const {
    flash: flashActivity,
    clearFlash: clearActivityFlash,
    label: activityFlashLabel,
    visible: activityFlashVisible,
    pulse: activityFlashPulse,
    fadeMs: activityFlashFadeMs,
  } = useActivityFlash();

  const pausePlayback = useCallback(() => {
    setPlaying(false);
  }, []);

  const pauseUnwind = useCallback(() => {
    setUnwinding(false);
  }, []);

  const stopMotion = useCallback(() => {
    pausePlayback();
    pauseUnwind();
  }, [pausePlayback, pauseUnwind]);

  const disposeMachine = useCallback(() => {
    machineRef.current?.free();
    machineRef.current = null;
  }, []);

  const clearViewState = useCallback(() => {
    stopMotion();
    disposeMachine();
    setSnapshot(null);
    setSymbolStateTable(null);
    setDiagramDot(null);
    setDiagramInitialState("");
    setHeadSymbol("");
  }, [disposeMachine, stopMotion]);

  const refreshFromMachine = useCallback((machine: WasmMachine) => {
    const snap = parseSnapshot(machine.snapshot());
    setSnapshot(snap);
    setHeadSymbol(machine.tape_render(snap.head, snap.head));
    setRenderTick((n) => n + 1);
  }, []);

  const bindMachine = useCallback(
    (machine: WasmMachine) => {
      stopMotion();
      disposeMachine();
      machineRef.current = machine;
      clear();
      setSimulationError(null);
      setSymbolStateTable(parseSymbolStateTable(machine.symbol_state_table()));
      setDiagramDot(machine.dotWithIds());
      setDiagramInitialState(parseSnapshot(machine.snapshot()).state);
      refreshFromMachine(machine);
    },
    [clear, disposeMachine, stopMotion, refreshFromMachine],
  );

  useEffect(() => {
    return () => {
      stopMotion();
      disposeMachine();
    };
  }, [disposeMachine, stopMotion]);

  const handlePlayPause = useCallback(() => {
    pauseUnwind();
    setPlaying((active) => {
      if (active) {
        flashActivity("Pause");
      }
      return !active;
    });
  }, [flashActivity, pauseUnwind]);

  const handleUnwindPlayPause = useCallback(() => {
    pausePlayback();
    setUnwinding((active) => {
      if (active) {
        flashActivity("Pause");
      }
      return !active;
    });
  }, [flashActivity, pausePlayback]);

  useEffect(() => {
    if (playing || unwinding) {
      clearActivityFlash();
    }
  }, [playing, unwinding, clearActivityFlash]);

  const handleStepRef = useRef<() => void>(() => {});
  const handleRewindRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!playing) {
      return;
    }

    const intervalMs = 1000 / STEPS_PER_SEC;
    const id = window.setInterval(() => handleStepRef.current(), intervalMs);
    return () => window.clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (!unwinding) {
      return;
    }

    const intervalMs = 1000 / STEPS_PER_SEC;
    const id = window.setInterval(() => handleRewindRef.current(), intervalMs);
    return () => window.clearInterval(id);
  }, [unwinding]);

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

  const handleStep = useCallback(
    (fromPlayback = false) => {
      if (!fromPlayback) {
        stopMotion();
      }

      const machine = machineRef.current;
      if (!machine || !snapshot || snapshot.halted) {
        pausePlayback();
        return;
      }

      if (!fromPlayback) {
        flashActivity("Step");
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

        if (after.halted) {
          pausePlayback();
          flashActivity("Halt");
        }
      } catch (err) {
        pausePlayback();
        setSimulationError(formatWasmError(err));
      }
    },
    [
      flashActivity,
      snapshot,
      pausePlayback,
      push,
      refreshFromMachine,
      stopMotion,
    ],
  );

  useEffect(() => {
    handleStepRef.current = () => {
      handleStep(true);
    };
  }, [handleStep]);

  const handleRewind = useCallback(
    (fromUnwind = false) => {
      if (!fromUnwind) {
        stopMotion();
        flashActivity("Back");
      }

      const machine = machineRef.current;
      const last = entries[entries.length - 1];
      if (!machine || !last) {
        pauseUnwind();
        return;
      }

      try {
        machine.undo(JSON.stringify(last.step));
        pop();
        setSimulationError(null);
        refreshFromMachine(machine);
        if (entries.length <= 1) {
          pauseUnwind();
        }
      } catch (err) {
        pauseUnwind();
        setSimulationError(formatWasmError(err));
      }
    },
    [flashActivity, entries, pauseUnwind, pop, refreshFromMachine, stopMotion],
  );

  useEffect(() => {
    handleRewindRef.current = () => {
      handleRewind(true);
    };
  }, [handleRewind]);

  const handleRewindTo = useCallback(
    (targetCount: number) => {
      stopMotion();
      const machine = machineRef.current;
      if (!machine || targetCount >= entries.length) {
        return;
      }

      flashActivity("Back");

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
    [flashActivity, entries, rewindTo, refreshFromMachine, stopMotion],
  );

  const handleReset = useCallback(() => {
    stopMotion();
    flashActivity("Reset");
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
  }, [flashActivity, clear, refreshFromMachine, stopMotion]);

  const canStep = Boolean(snapshot && !snapshot.halted);

  useEffect(() => {
    if (!canStep) {
      pausePlayback();
    }
  }, [canStep, pausePlayback]);

  useEffect(() => {
    if (entries.length === 0) {
      pauseUnwind();
    }
  }, [entries.length, pauseUnwind]);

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
    canStep,
    playing,
    unwinding,
    activityFlashLabel,
    activityFlashVisible,
    activityFlashPulse,
    activityFlashFadeMs,
    renderWindow,
    bindMachine,
    clearViewState,
    handleStep,
    handlePlayPause,
    handleUnwindPlayPause,
    handleRewind,
    handleReset,
    handleRewindTo,
  };
}

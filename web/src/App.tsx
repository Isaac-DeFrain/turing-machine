import { useCallback, useEffect, useRef, useState } from "react";

import { WasmMachine } from "../pkg/tm_wasm.js";

import binaryAddRules from "../../examples/binary_add/rules.csv?raw";
import binaryAddInit from "../../examples/binary_add/init.yaml?raw";

import { Banner } from "./components/Banner";
import { LoadPanel } from "./components/LoadPanel";
import { SimulationPanel } from "./components/SimulationPanel";
import { useWasmBoot } from "./hooks/useWasmBoot";
import { formatWasmError, parseSnapshot } from "./tm/format";
import type { InitFormat, Snapshot } from "./tm/types";

const TAPE_WINDOW = 12;

function tapeView(machine: WasmMachine, snap: Snapshot) {
  const left = snap.head - TAPE_WINDOW;
  const right = snap.head + TAPE_WINDOW;
  return { left, symbols: machine.tape_render(left, right) };
}

export function App() {
  const { ready: wasmReady, bootError } = useWasmBoot();

  const machineRef = useRef<WasmMachine | null>(null);
  const [rulesText, setRulesText] = useState("");
  const [initText, setInitText] = useState("");
  const [initFormat, setInitFormat] = useState<InitFormat>("yaml");
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [tapeLeft, setTapeLeft] = useState(0);
  const [tapeSymbols, setTapeSymbols] = useState("");

  const refreshFromMachine = useCallback((machine: WasmMachine) => {
    const snap = parseSnapshot(machine.snapshot());
    const tape = tapeView(machine, snap);
    setSnapshot(snap);
    setTapeLeft(tape.left);
    setTapeSymbols(tape.symbols);
  }, []);

  const initMachine = useCallback(() => {
    setError(null);
    try {
      machineRef.current?.free();
      const machine = new WasmMachine(rulesText, initText, initFormat);
      machineRef.current = machine;
      refreshFromMachine(machine);
    } catch (err) {
      machineRef.current = null;
      setSnapshot(null);
      setError(formatWasmError(err));
    }
  }, [rulesText, initText, initFormat, refreshFromMachine]);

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
      machineRef.current = machine;
      refreshFromMachine(machine);
    } catch (err) {
      machineRef.current = null;
      setSnapshot(null);
      setError(formatWasmError(err));
    }
  }, [refreshFromMachine]);

  const handleStep = useCallback(() => {
    const machine = machineRef.current;
    if (!machine) {
      return;
    }
    try {
      machine.step();
      setError(null);
      refreshFromMachine(machine);
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [refreshFromMachine]);

  const handleReset = useCallback(() => {
    const machine = machineRef.current;
    if (!machine) {
      return;
    }
    try {
      machine.reset();
      setError(null);
      refreshFromMachine(machine);
    } catch (err) {
      setError(formatWasmError(err));
    }
  }, [refreshFromMachine]);

  const canInitialize =
    wasmReady && rulesText.length > 0 && initText.length > 0;

  return (
    <>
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
      {snapshot && (
        <SimulationPanel
          snapshot={snapshot}
          tapeLeft={tapeLeft}
          tapeSymbols={tapeSymbols}
          onStep={handleStep}
          onReset={handleReset}
        />
      )}
    </>
  );
}

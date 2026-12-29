import init, { WasmMachine } from "../pkg/tm_wasm.js";

import binaryAddRules from "../../examples/binary_add/rules.csv?raw";
import binaryAddInit from "../../examples/binary_add/init.yaml?raw";

const TAPE_WINDOW = 12;

interface Snapshot {
  state: string;
  head: number;
  step_count: number;
  halted: boolean;
}

function initFormatFromFilename(name: string): "yaml" | "json" | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    return "yaml";
  }
  if (lower.endsWith(".json")) {
    return "json";
  }
  return null;
}

function formatWasmError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

const wasmStatus =
  document.querySelector<HTMLParagraphElement>("#wasm-status")!;
const errorEl = document.querySelector<HTMLParagraphElement>("#error")!;
const rulesInput = document.querySelector<HTMLInputElement>("#rules-file")!;
const initInput = document.querySelector<HTMLInputElement>("#init-file")!;
const loadExampleBtn =
  document.querySelector<HTMLButtonElement>("#load-example")!;
const initBtn = document.querySelector<HTMLButtonElement>("#init-machine")!;
const simPanel = document.querySelector<HTMLElement>("#sim-panel")!;
const haltedBanner =
  document.querySelector<HTMLParagraphElement>("#halted-banner")!;
const stateValue = document.querySelector<HTMLElement>("#state-value")!;
const stepCountEl = document.querySelector<HTMLElement>("#step-count")!;
const headIndexEl = document.querySelector<HTMLElement>("#head-index")!;
const tapeEl = document.querySelector<HTMLElement>("#tape")!;
const stepBtn = document.querySelector<HTMLButtonElement>("#step-btn")!;
const resetBtn = document.querySelector<HTMLButtonElement>("#reset-btn")!;

let rulesText = "";
let initText = "";
let initFormat: "yaml" | "json" = "yaml";
let machine: WasmMachine | null = null;

function setError(message: string | null): void {
  if (message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  } else {
    errorEl.textContent = "";
    errorEl.hidden = true;
  }
}

function updateInitButton(): void {
  initBtn.disabled = rulesText.length === 0 || initText.length === 0;
}

function parseSnapshot(json: string): Snapshot {
  const snap = JSON.parse(json) as Snapshot;
  return snap;
}

function renderTape(m: WasmMachine, snap: Snapshot): void {
  const left = snap.head - TAPE_WINDOW;
  const right = snap.head + TAPE_WINDOW;
  const symbols = m.tape_render(left, right);

  tapeEl.replaceChildren();

  for (let i = 0; i < symbols.length; i += 1) {
    const index = left + i;
    const cell = document.createElement("span");
    cell.className = "tape-cell";

    if (index === snap.head) {
      cell.classList.add("head");
      cell.setAttribute("aria-current", "true");
    }

    cell.title = `index ${index}`;
    cell.textContent = symbols[i] ?? "_";
    tapeEl.append(cell);
  }
}

function refreshUi(): void {
  if (!machine) {
    return;
  }

  const snap = parseSnapshot(machine.snapshot());
  stateValue.textContent = snap.state;
  stepCountEl.textContent = String(snap.step_count);
  headIndexEl.textContent = String(snap.head);
  haltedBanner.hidden = !snap.halted;
  stepBtn.disabled = snap.halted;
  renderTape(machine, snap);
}

function initMachine(): void {
  setError(null);
  try {
    machine?.free();
    machine = new WasmMachine(rulesText, initText, initFormat);
    simPanel.hidden = false;
    refreshUi();
  } catch (err) {
    machine = null;
    simPanel.hidden = true;
    setError(formatWasmError(err));
  }
}

rulesInput.addEventListener("change", async () => {
  const file = rulesInput.files?.[0];
  if (!file) {
    return;
  }

  rulesText = await file.text();
  updateInitButton();
});

initInput.addEventListener("change", async () => {
  const file = initInput.files?.[0];
  if (!file) {
    return;
  }

  const fmt = initFormatFromFilename(file.name);
  if (!fmt) {
    setError("Init file must be .yaml, .yml, or .json");
    return;
  }

  initFormat = fmt;
  initText = await file.text();
  setError(null);
  updateInitButton();
});

loadExampleBtn.addEventListener("click", () => {
  rulesText = binaryAddRules;
  initText = binaryAddInit;
  initFormat = "yaml";
  setError(null);
  updateInitButton();
  initMachine();
});

initBtn.addEventListener("click", () => {
  initMachine();
});

stepBtn.addEventListener("click", () => {
  if (!machine) {
    return;
  }

  try {
    machine.step();
    refreshUi();
  } catch (err) {
    setError(formatWasmError(err));
  }
});

resetBtn.addEventListener("click", () => {
  if (!machine) {
    return;
  }

  try {
    machine.reset();
    setError(null);
    refreshUi();
  } catch (err) {
    setError(formatWasmError(err));
  }
});

async function boot(): Promise<void> {
  try {
    await init();
    wasmStatus.textContent = "WASM ready — load files or use the example.";
    loadExampleBtn.disabled = false;
    initBtn.disabled = rulesText.length === 0 || initText.length === 0;
  } catch (err) {
    wasmStatus.textContent = "Failed to load WASM.";
    setError(formatWasmError(err));
    loadExampleBtn.disabled = true;
  }
}

boot();

---
name: Tape UI rewind
overview: "Show the tape as one row sized to fit its container, with the head fixed in the center, grey index labels, the direction of the last move, and a flash on the cell just written. Add undo-based rewind: each applied step is logged to localStorage for the session, with a Step back button and a clickable history list. Add a symbol state table that highlights the cell for the current state and the symbol under the head."
todos:
  - id: core-undo
    content: Add Deserialize to StepResult + Machine::undo with validation and tests
    status: completed
  - id: wasm-undo
    content: Expose WasmMachine::undo(step_json) + extend wasm test; rebuild pkg
    status: completed
  - id: web-history
    content: Types, parseStepResult, useStepHistory (localStorage tm.history), App wiring (step/back/rewindTo/clear)
    status: completed
  - id: tape-row
    content: "Tape: single row, ResizeObserver cell count, centered head marker, grey indices"
    status: completed
  - id: anim-direction
    content: Write animation keyframes in style.css; Last move MetaItem; Step back button; StepHistory list
    status: completed
  - id: symbol-state-table
    content: TransitionTable::symbol_state_table() (serde SymbolStateTable) + WasmMachine::symbol_state_table(); SymbolStateTableView component highlighting (state, head symbol) cell with CSS transition
    status: completed
  - id: verify-docs
    content: Lint/test/build, manual check, update design.plan.md (incl. future graph step animation note)
    status: completed
isProject: false
---

# Tape UI tweaks + rewind

Update the web UI section and phase table in [.cursor/plans/design.plan.md](.cursor/plans/design.plan.md), including the future graph animation below.

## Data flow

```mermaid
flowchart LR
  StepBtn[Step] --> WasmStep["WasmMachine.step()"]
  WasmStep -->|"StepResult applied"| History[useStepHistory]
  History --> LocalStorage["localStorage tm.history"]
  BackBtn["Step back / history click"] --> History
  History -->|"last entry"| WasmUndo["WasmMachine.undo(json)"]
  WasmUndo --> Refresh[refreshFromMachine]
  Refresh --> TapeView["Tape: measures width, calls renderWindow"]
```

## 1. Rust: undo support

- [crates/tm-core/src/machine.rs](crates/tm-core/src/machine.rs): add `Deserialize` to `StepResult` (and keep the `kind` tag). Add `Machine::undo(&mut self, step: &StepResult) -> Result<()>`:
  - Fail fast with `TmError` if the step is `Halted`, `step_count == 0`, `head_after != self.head`, or `next_state != self.state`.
  - `tape.write(head_before, Sym(head))`, `head = head_before`, `state = prev_state`, `step_count -= 1`.
- Test in [crates/tm-core/tests/binary_add.rs](crates/tm-core/tests/binary_add.rs): step N times, then undo N times, and the snapshot equals the initial snapshot. Undo with a stale or mismatched step returns an error.
- [crates/tm-wasm/src/lib.rs](crates/tm-wasm/src/lib.rs): `pub fn undo(&mut self, step_json: &str)`, which parses with `serde_json` and calls `machine.undo`; errors are mapped with `js_err`. Extend the roundtrip test so it steps, undoes, and compares snapshots.

## 2. Web types + history hook

- [web/src/tm/types.ts](web/src/tm/types.ts): add `Direction = "L" | "R"`, `AppliedStep` (mirrors `StepResult::Applied`), and `HistoryEntry { step: AppliedStep; fromState: string; toState: string }`. The labels come from the snapshots before and after the step, because `StepResult` only carries numeric `StateId`.
- [web/src/tm/format.ts](web/src/tm/format.ts): add `parseStepResult(json)`, following the same pattern as `parseSnapshot`.
- New `web/src/hooks/useStepHistory.ts` provides `entries`, `current` (the last entry or `null`), `push(entry)`, `pop()` and `clear()`, persisted under the localStorage key `tm.history`. The log covers one session only and is cleared on Initialize, Load example and Reset.
- `current` is the only "what just happened" value. The tape flash, the Last move display, and later the graph animation all read it, so rewinding updates every view the same way.

## 3. App wiring ([web/src/App.tsx](web/src/App.tsx))

- Remove `TAPE_WINDOW`, `tapeView`, and the `tapeLeft`/`tapeSymbols` state. Pass `renderWindow = (l, r) => machine.tape_render(l, r)` down instead.
- `handleStep`: parse the result. If it is `applied`, push a `HistoryEntry` built from the previous and next snapshot state labels.
- `handleStepBack`: call `machine.undo(JSON.stringify(last.step))`, then `pop()` and refresh.
- `handleRewindTo(count)`: call `handleStepBack` in a loop until `entries.length === count`.
- Call `clear()` from `initMachine`, `loadExampleAndInit` and `handleReset`.

## 4. Tape component ([web/src/components/Tape.tsx](web/src/components/Tape.tsx))

- Props: `head`, `renderWindow`, and `lastWrite?: { index; stepCount }`.
- Use `flex-nowrap overflow-hidden` in place of `flex-wrap`, with fixed-width cells (`w-10`).
- A small `useVisibleCells(ref)` hook uses a `ResizeObserver` to measure the container width and the first cell's width plus the gap. It computes an odd cell count, `radius = (count - 1) / 2`.
- The tape renders `head - radius .. head + radius`, so the head always sits in the middle cell. A fixed center marker (caret below) sits under the middle slot.
- Each cell is a column: a grey index on top (`text-[10px] text-muted tabular-nums`), with the symbol box below.
- The written cell gets a `motion-safe:animate-tape-write` class. Its React key includes `stepCount`, so the animation replays on every write.

## 5. Direction, history UI, styles

- [web/src/components/SimulationPanel.tsx](web/src/components/SimulationPanel.tsx): add a `MetaItem` "Last move" showing `← L` / `R →` / `—`. Add a **Step back** button, disabled when there is no history. Render a new `StepHistory` component.
- New `web/src/components/StepHistory.tsx`: a scrollable, compact list with rows like `#n  a → b  read 0 / write 1  R`. Clicking a row rewinds to that step. Reuse `Button` and `Panel` styling conventions.
- [web/src/style.css](web/src/style.css): add `--animate-tape-write` in `@theme`, plus `@keyframes tape-write` (a short scale and background flash using `--color-accent`). No inline styles.

## 6. Symbol state table with active cell

Render the transition table laid out like `rules.csv`: one row per symbol read, one column per state, and each cell showing `write|D|next`. Highlight the cell for the current state and the symbol under the head.

- [crates/tm-core/src/csv.rs](crates/tm-core/src/csv.rs): add `TransitionTable::symbol_state_table(&self) -> SymbolStateTable`, with a serde type `SymbolStateTable { states: Vec<String>, rows: Vec<SymbolStateRow> }` and `SymbolStateRow { read: char, cells: Vec<Option<String>> }`. Columns follow `states` and rows follow `alphabet`, so the CSV order is kept. Each cell is built from `transition(state, read)` and formatted the way the CSV parser reads it. Unit test: the symbol state table for the `binary_add` rules matches the CSV contents.
- [crates/tm-wasm/src/lib.rs](crates/tm-wasm/src/lib.rs): add `symbol_state_table()`, which returns JSON. The rules never change while the machine runs, so App fetches the table once per Initialize, Load example and Reset.
- [web/src/tm/types.ts](web/src/tm/types.ts) and [web/src/tm/format.ts](web/src/tm/format.ts): add `SymbolStateTable` and `parseSymbolStateTable`.
- New `web/src/components/SymbolStateTableView.tsx`, rendered inside `SimulationPanel` under the tape. The `View` suffix keeps the component name from clashing with the `SymbolStateTable` type. Props are `table`, `state` and `headSymbol`; `headSymbol` comes from `renderWindow(head, head)`, so no extra WASM call is needed.
  - The active cell uses the head colors (`bg-head border-head-line font-bold`). Cells carry `transition-colors duration-200`, so the highlight slides smoothly as the active cell changes on each step or rewind.
  - When the machine has halted, the active cell is empty. That cell gets the `halted` color, which shows why the machine stopped.
  - The cell for the previous step (`current.fromState`, `current.step.head`) gets a faint `ring-accent/40` ring. This shows the transition just taken, and the future graph animation uses the same data.
  - Read symbols are row headers (`th scope="row"`) and states are column headers; empty cells display as `·`.

## Future: graph step animation (out of scope here)

Goal: on each step (and on rewind), highlight the edge taken on the transition graph SVG, then the resulting state node.

What this plan already provides: `HistoryEntry` holds `fromState`, `toState` and `step.head` (the read symbol). Together these identify exactly one edge, because the machine is deterministic and `(from, read)` is unique. No later changes to the history format are needed.

Later work, done together with the phase 4 Diagram tab:

- [crates/tm-core/src/dot.rs](crates/tm-core/src/dot.rs): add stable Graphviz `id` attributes, e.g. `id="node-<label>"` on states and `id="edge-<from>-<read>"` on edges. Graphviz copies these into the SVG `<g id>` elements. This changes the expected output in the `dot_snapshot_stable` / `dot_marks_initial_state` tests, so do it as an opt-in `DotStyle` flag (or a separate web-only writer) rather than editing the existing snapshots.
- Render DOT to SVG in the browser with the Graphviz WASM dependency planned for phase 4 (audit it when it is added).
- A `GraphView` component looks up those ids from `current` and toggles CSS classes: the edge animates first, then the node. Keyframes go in `style.css`, wrapped in `motion-safe`.

## Verification

- `nix develop -c just lint`, `nix develop -c just test`, `nix develop -c just web` (rebuild pkg), then `npm run build` in `web/` via `nix develop -c`.
- Manually check with `just web-dev`: resize the window and the cell count adapts while the head stays centered; Step flashes the written cell and shows the direction; Step back and history clicks restore the tape and state; Reset clears the log; the symbol state table highlight follows each step and rewind, and the empty cell is marked when the machine halts.

## Suggested commits

- `feat(core): add Machine::undo and wasm binding`
- `feat(web): single-row centered tape with indices and write animation`
- `feat(web): step history in localStorage with rewind`
- `feat(web): symbol state table with active transition highlight`

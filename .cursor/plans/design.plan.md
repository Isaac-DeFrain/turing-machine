---
name: Turing Machine Rust
overview: "Greenfield Rust workspace: shared core for CSV rules plus YAML or JSON init, DOT/Graphviz export, a CLI, and a browser UI (WASM) that steps the machine at `STEPS_PER_SEC`."
todos:
  - id: scaffold-workspace
    content: "Create Cargo workspace: tm-core, tm-cli, tm-wasm stubs; README format spec"
    status: completed
  - id: implement-core
    content: CSV + init (YAML/JSON) parsers, TransitionTable, Tape, Machine::step, validation + unit/integration tests
    status: completed
  - id: dot-export
    content: Implement DOT writer and tm-cli validate/dot/run commands
    status: completed
  - id: wasm-api
    content: tm-wasm with init/step/snapshot/dot + serde snapshots
    status: completed
  - id: web-ui
    content: "Vite TS app: file load, tape view, play/pause, STEPS_PER_SEC, Graphviz SVG tab"
    status: completed
  - id: ci-optional
    content: GitHub Actions rustfmt/clippy/test (optional; Nix flake check exists today)
    status: completed
  - id: github-pages
    content: "Deploy web UI to GitHub Pages (BASE_PATH, deploy-pages workflow, web-release)"
    status: completed
isProject: false
---

# Turing machine (Rust + web animation)

## Status snapshot (2025-12-28)

| Area               | State    | Notes                                                                                                                                     |
| ------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1**        | **Done** | Core, DOT, workspace crates, README, `examples/binary_add` + `rule_110`.                                                                  |
| **Phase 2**        | **Done** | `tm-cli` validate/dot/run; `--svg` via Graphviz `dot`; checked-in diagrams beside each [`examples/`](examples/) machine in README.        |
| **Workspace**      | Done     | [`tm-core`](crates/tm-core/), [`tm-cli`](crates/tm-cli/), [`tm-wasm`](crates/tm-wasm/), [`web/`](web/) (Vite; WASM pkg under `web/pkg/`). |
| **tm-core**        | Done     | CSV, init, tape repeats, `Machine::step` / `snapshot`, [`dot.rs`](crates/tm-core/src/dot.rs), proptest helpers.                           |
| **tm-cli**         | Done     | `-d` / `-r`+`-i`; `dot -o DIR [--svg]` writes `DIR/{stem}.dot` (+ `.svg`).                                                                |
| **tm-wasm / web**  | **Done** | [`WasmMachine`](crates/tm-wasm/src/lib.rs) + [`web/`](web/) UI (step, play/pause, tape, manifests, diagram, symbol state table).          |
| **Docs / tooling** | Done     | [`justfile`](justfile) (`ci`, `web-release`); [CI](.github/workflows/ci.yml) + [Pages deploy](.github/workflows/deploy-pages.yml).        |

**Next slice:** Phase 5 polish (persistence, trace export); phase 4 play/pause + diagram complete.

## Goals

- **Rules**: transition table in CSV (rows = tape symbols **read**; columns = states; cell = `write|L/R|nextState` — read symbol is the row label, not repeated in the cell).
- **Config**: [`init.yaml`](init.yaml) or [`init.json`](init.json) with the same fields (`state`, `tape`, optional `blank`).
- **Diagram**: Graphviz DOT (states as nodes; edges labeled `read → write; L` or `read → write; R`; init tape symbol under head in a **white box**; initial state node highlighted green).
- **Animation (web)**: discrete steps in the browser, rate controlled by `STEPS_PER_SEC`.

## Formal semantics

```mermaid
flowchart LR
  subgraph inputs [Inputs]
    CSV[rules.csv]
    Init[init.yaml or init.json]
  end
  subgraph core [tm-core]
    Parse[parse and validate]
    TM[Machine plus Tape]
    Step[step once]
    DOT[emit DOT]
  end
  subgraph surfaces [Surfaces]
    CLI[tm-cli]
    WASM[tm-wasm]
    Web[web UI]
  end
  CSV --> Parse
  Init --> Parse
  Parse --> TM
  TM --> Step
  TM --> DOT
  TM --> WASM
  WASM --> Web
  DOT --> CLI
  Step --> CLI
```

**Machine model** (single-track, deterministic):

| Concept    | Definition                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| States     | String labels in CSV headers and cells (no `,`); internal ids via `StateMap` (first-seen order).                    |
| Alphabet   | Row labels in the `head` column (header name ignored); optional `blank` in init file (default `_` in examples).     |
| Transition | At state `s`, reading `r`: if cell `(r, s)` parses to `w\|D\|s'` then write `w`, move head `D ∈ {L,R}`, go to `s'`. |
| Halt       | No transition for `(current_state, symbol_under_head)` — machine stops; UI shows halted.                            |
| Tape       | Sparse map `i32 → char` with head index `i32`; unwritten cells behave as `blank`; optional repeating sides.         |

**Cell grammar** (strict, fail-fast):

- Pattern: `{write}\|{L\|R}\|{next_state}` (trim whitespace).
- `write` is a single Unicode scalar (one grapheme for v1; document if you need multi-char symbols later).
- `next_state` is a state label (same rules as column headers).
- Empty CSV cell = no transition for that `(read, state)` pair.

**Example CSV** ([`examples/binary_add/rules.csv`](examples/binary_add/rules.csv)):

```csv
head,a,b,c
0,1|R|b,1|R|c,1|R|a
1,0|L|b,0|L|c,0|R|a
```

**Example init (YAML)** — [`examples/binary_add/init.yaml`](examples/binary_add/init.yaml):

```yaml
state: "a"
tape: "10|11"
```

**Example init (JSON)** — [`examples/binary_add/init.json`](examples/binary_add/init.json):

```json
{
  "state": "a",
  "tape": "10|11"
}
```

**Init format detection**:

- **CLI / `load_from_paths`**: by init path extension — `.yaml`/`.yml` → YAML; `.json` → JSON; otherwise error with hint.
- **WASM / string-only loads**: pass `InitFormat` from the web app (file extension); optional [`detect_init_format_heuristic`](crates/tm-core/src/init.rs) for pasted text only.

**Why split crates**: keeps the step loop testable without WASM/IO; CLI and web share one parser and one `Machine::step()`.

## `tm-core` API (current)

Implemented in [`crates/tm-core/src/lib.rs`](crates/tm-core/src/lib.rs):

| Surface                                 | Role                                                              |
| --------------------------------------- | ----------------------------------------------------------------- |
| `parse_rules_csv`                       | Build `TransitionTable` from CSV text                             |
| `parse_init_str` / `InitFormat`         | Deserialize init YAML or JSON                                     |
| `load_from_paths` / `load_from_strings` | Rules + init → `Machine`                                          |
| `Machine::step`                         | `StepResult::Applied { … }` or `Halted { … }` (serde-tagged JSON) |
| `Machine::snapshot`                     | `Snapshot { state, head, step_count, tape, halted }`              |
| `Machine::tape_string(left, right)`     | Render inclusive index range (UI window)                          |
| `Machine::write_dot`                    | DOT with initial state + symbol under head                        |
| `write_dot(table, …)`                   | Lower-level DOT when no live machine                              |

**Validation errors**: single `TmError` (`thiserror`); unknown state, duplicate transitions, bad cells, init/state/tape alphabet mismatches.

**Tests**: integration fixtures under `crates/tm-core/tests/`; DOT normalized snapshot in `dot.rs`; proptest for tape/init generators.

## `tm-cli` commands

Binary [`crates/tm-cli/src/main.rs`](crates/tm-cli/src/main.rs) using `clap`:

| Command                                            | Purpose                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| `tm validate -d <DIR>` or `-r rules.csv -i <init>` | Parse + validate; `-d` uses `DIR/rules.csv` + `DIR/init.{yaml,yml,json}` |
| `tm dot … -o <DIR> [--svg]`                        | Write `DIR/{stem}.dot` and optionally `DIR/{stem}.svg`                   |
| `tm run … [--max-steps N] [--trace]`               | Run until halt or cap; optional step trace on stderr                     |

## Graphviz usage

- **CLI**: `tm dot -o examples/binary_add --svg` (requires `dot` on `PATH`; in `nix develop`).
- **Repo assets**: `just examples` runs [`scripts/generate-example-svgs.sh`](scripts/generate-example-svgs.sh); README embeds [`examples/binary_add/binary_add.svg`](examples/binary_add/binary_add.svg) and [`examples/rule_110/rule_110.svg`](examples/rule_110/rule_110.svg).
- **Web diagram tab (phase 4)**: bundle **@hpcc-js/wasm** Graphviz (or similar) to layout DOT client-side into SVG — no server.

## Web UI (`web/`)

**Stack**: Vite + React + TypeScript, Tailwind CSS v4 utility classes (theme tokens in [`web/src/style.css`](web/src/style.css)), WASM from `tm-wasm` (`just web` → `web/pkg/`).

**Shipped (phase 3 + tape UI):** file inputs, one-click `binary_add`, single-row tape (viewport-sized window, head centered, index labels), symbol state table with active cell highlight, write flash animation, last-move direction, Step / Step back / Reset, per-session step history in `localStorage` (`tm.history`) with clickable rewind, halted banner, state / step count / head index.

**Phase 4 UX (remaining):**

- ~~**Diagram**: client-side Graphviz from `WasmMachine::dotWithIds()`; highlight current state (blue) and last edge (`tm-edge:<from>:<read>`, orange) via CSS on stable DOT `id`s.~~ **Done** ([`StateDiagram`](web/src/components/StateDiagram.tsx), [`write_dot_with_ids`](crates/tm-core/src/dot.rs)).

- ~~**Controls**: Play/Pause, `STEPS_PER_SEC` (default `4`), optional max-steps guard.~~ **Done** ([`STEPS_PER_SEC`](web/src/constants.ts), [`useMachineSimulation`](web/src/hooks/useMachineSimulation.ts)); optional max-steps guard still open.

**Animation loop**:

```text
intervalMs = 1000 / STEPS_PER_SEC
on tick: wasm.step(); if halted → pause; refresh snapshot → re-render tape
```

**WASM boundary** (target — [`crates/tm-wasm/src/lib.rs`](crates/tm-wasm/src/lib.rs)):

| JS export                                                     | Rust                                                     |
| ------------------------------------------------------------- | -------------------------------------------------------- |
| `init_machine(rules_csv, init_str, format: "yaml" \| "json")` | `load_from_strings` → wrap `Machine`                     |
| `step()`                                                      | `Machine::step` → JSON string (`serde_json`)             |
| `snapshot()`                                                  | `Machine::snapshot` → JSON string                        |
| `dot()` / `dotWithIds()`                                      | `write_dot` / `write_dot_with_ids` → UTF-8 string        |
| `reset()`                                                     | Re-parse from stored rules/init (keep strings in handle) |
| `tape_render(left, right)`                                    | `Machine::tape_string` (convenience for UI window)       |
| `undo(step_json)`                                             | `Machine::undo` (reverse one applied step)               |
| `symbol_state_table()`                                        | `TransitionTable::symbol_state_table` as JSON            |

Errors: map `TmError` to `String` / `JsError` at the boundary; no panics across WASM.

```mermaid
sequenceDiagram
  participant User
  participant Web as Web_UI
  participant Wasm as tm_wasm
  participant Core as tm_core
  User->>Web: load CSV and init YAML or JSON
  Web->>Wasm: init_machine
  Wasm->>Core: load_from_strings
  loop each tick while playing
    Web->>Wasm: step
    Wasm->>Core: Machine::step
    Web->>Wasm: snapshot
    Web->>Web: render tape
  end
```

## Phase 3 — implementation checklist (`tm-wasm` + minimal web)

Do in order; check off in this file as items land.

### 3a — `tm-wasm` crate

- [x] `wasm-bindgen` + JSON `String` via `serde_json` for `step` / `snapshot`.
- [x] `wasm32-unknown-unknown` + `wasm-pack` in README / `flake.nix` devShell (`just web` → `web/pkg/`).
- [x] [`WasmMachine`](crates/tm-wasm/src/lib.rs): stored rules/init for `reset()`; `tape_render`, `dot`.
- [x] Host smoke test (`binary_add` fixture).
- [x] `console_error_panic_hook` (default feature; `#[wasm_bindgen(start)]` in [`lib.rs`](crates/tm-wasm/src/lib.rs)).

### 3b — Minimal `web/`

- [x] Vite + React + TypeScript scaffold ([`web/`](web/)); external CSS only ([`style.css`](web/src/style.css)).
- [x] `package.json` + [`just web`](justfile): `wasm-pack` → `web/pkg/`.
- [x] File inputs + **Load `binary_add` example** → `WasmMachine` → tape from `tape_render` / `snapshot`.
- [x] **Step** / **Reset**; show `halted`, `step_count`, state, head index.

**Exit criteria for phase 3:** `binary_add` loads in browser; one step updates tape and state without reload. _(Verify with `just web-dev`.)_

## Incremental delivery

| Phase          | Deliverable                                                                      | Status                           |
| -------------- | -------------------------------------------------------------------------------- | -------------------------------- |
| **1**          | `tm-core` parse + step + tests; example CSV + init YAML/JSON; README format spec | **Done**                         |
| **2**          | `tm-cli` validate/dot/run; diagram export + README SVGs                          | **Done**                         |
| **3**          | `tm-wasm` + minimal web loader, manual step, tape render                         | **Done** (phase 4 next)          |
| **4**          | Play/pause + `STEPS_PER_SEC`; WASM Graphviz diagram with step highlighting       | **Done** (max-steps UI optional) |
| **5** (polish) | URL hash or localStorage for last files; keyboard shortcuts; export run trace    | Partial (hosting on Pages done)  |

## Tooling and quality

- **Edition**: Rust 2021; [`just lint`](justfile) runs `cargo fmt --check`, `clippy -D warnings`, `cargo machete`, `shellcheck` + `shfmt` on [`scripts/`](scripts/).
- **Licenses**: MIT OR Apache-2.0 ([`LICENSE-MIT`](LICENSE-MIT), [`LICENSE-APACHE`](LICENSE-APACHE)).
- **Nix**: `nix develop` for toolchain + Graphviz + just; `nix build` packages `tm-core` only.
- **Deps**: `serde`, `serde_yaml`, `serde_json` for init; rules stay CSV (`csv` crate).

## Risks / decisions (already chosen)

- **Rust + browser**: simulation in WASM; no backend required for animation.
- **Infinite tape**: `i32` head + sparse storage + repeat patterns — document overflow as out-of-scope for v1.
- **Non-determinism**: not supported; duplicate `(read, state)` cells are a parse error.

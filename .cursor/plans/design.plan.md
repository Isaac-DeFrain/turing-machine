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
    status: pending
  - id: web-ui
    content: "Vite TS app: file load, tape view, play/pause, STEPS_PER_SEC, Graphviz SVG tab"
    status: pending
  - id: ci-optional
    content: GitHub Actions rustfmt/clippy/test (optional; Nix flake check exists today)
    status: pending
isProject: false
---

# Turing machine (Rust + web animation)

## Status snapshot (2025-12-27)

| Area               | State          | Notes                                                                                        |
| ------------------ | -------------- | -------------------------------------------------------------------------------------------- |
| **Phase 1**        | **Done**       | Core, DOT, workspace crates, README.                                                         |
| **Workspace**      | Done           | [`tm-core`](crates/tm-core/), [`tm-cli`](crates/tm-cli/), [`tm-wasm`](crates/tm-wasm/) stub. |
| **tm-core**        | Done           | Includes [`dot.rs`](crates/tm-core/src/dot.rs) (`write_dot`), DOT snapshot test.             |
| **tm-cli**         | Done (phase 2) | `validate`, `dot`, `run` with `--max-steps` / `--trace`.                                     |
| **tm-wasm / web**  | Pending        | Stub crate only; no `wasm-bindgen` API or `web/` yet.                                        |
| **Docs / tooling** | Partial        | README + CLI; [`flake.nix`](flake.nix) still packages `tm-core` only; no GitHub Actions.     |

**Next recommended slice:** `tm-wasm` bindings → minimal web loader (phase 3).

## Goals

- **Rules**: transition table in CSV (rows = tape symbols **read**; columns = states; cell = `write|L/R|nextState` — read symbol is the row label, not repeated in the cell).
- **Config**: [`init.yaml`](init.yaml) or [`init.json`](init.json) with the same fields (`state`, `tape`, optional `blank`).
- **Diagram**: Graphviz DOT (states as nodes; edges labeled `read -> write; L` or `read -> write; R`).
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
| Alphabet   | Row labels in the `read` column (e.g. `a`, `b`, `c`); optional `blank` in init file (default U+0000).               |
| Transition | At state `s`, reading `r`: if cell `(r, s)` parses to `w\|D\|s'` then write `w`, move head `D ∈ {L,R}`, go to `s'`. |
| Halt       | No transition for `(current_state, symbol_under_head)` — machine stops; UI shows halted.                            |
| Tape       | Sparse map `i32 → char` with head index `i32`; unwritten cells behave as `blank`.                                   |

**Cell grammar** (strict, fail-fast):

- Pattern: `{write}\|{L\|R}\|{next_state}` (trim whitespace).
- `write` is a single Unicode scalar (one grapheme for v1; document if you need multi-char symbols later).
- `next_state` is a state label (same rules as column headers).
- Empty CSV cell = no transition for that `(read, state)` pair.

**Example CSV** ([`examples/binary_add/rules.csv`](examples/binary_add/rules.csv)):

```csv
read,1,2,3
0,1|R|2,0|R|3,
1,1|L|2,0|L|3,
```

Header row: first column is the read symbol (header label ignored); remaining headers are state labels (`1`, `idle`, …).

**Init schema** (YAML or JSON — identical keys; one serde `InitConfig` type):

| Field   | Type              | Required | Notes                                                             |
| ------- | ----------------- | -------- | ----------------------------------------------------------------- |
| `state` | string or integer | yes      | Initial state label (`1` → `"1"`)                                 |
| `tape`  | string or object  | yes      | Linear, split (`left`/`right`, `\|` string), repeats — see README |
| `blank` | string (one char) | no       | Default U+0000 (`\0`)                                             |

**Example init (YAML)** — [`examples/binary_add/init.yaml`](examples/binary_add/init.yaml):

```yaml
state: 1
tape: "1011"
blank: "_"
```

**Example init (JSON)** — [`examples/binary_add/init.json`](examples/binary_add/init.json):

```json
{
  "state": 1,
  "tape": "1011",
  "blank": "_"
}
```

**Init format detection**:

- **CLI / `load_from_paths`**: by init path extension — `.yaml`/`.yml` → YAML; `.json` → JSON; otherwise error with hint.
- **WASM / string-only loads**: optional `InitFormat` argument, or heuristic (trim; leading `{` → JSON, else YAML); reject ambiguous input with a clear error.

## Repository layout (Cargo workspace)

```txt
turing-machine/
  Cargo.toml                 # workspace
  crates/
    tm-core/                 # pure logic, unit tests
    tm-cli/                  # dot, run, validate
    tm-wasm/                 # wasm-bindgen API for web
  web/                       # Vite + TypeScript (no inline styles; external CSS)
  examples/
    <name>/
      rules.csv
      init.yaml          # or init.json (same schema)
  README.md
```

**Why split crates**: keeps the step loop testable without WASM/IO; CLI and web share one parser and one `Machine::step()`.

## `tm-core` API (sketch)

Key types in [`crates/tm-core/src/lib.rs`](crates/tm-core/src/lib.rs) (split into `csv.rs`, `init.rs`, `machine.rs`, `dot.rs`):

- `TransitionTable { transitions: HashMap<(StateId, ReadSym), Transition> }` built from CSV.
- `Transition { write: Sym, dir: Direction, next: StateId }`.
- `Machine { table, tape: Tape, head: i32, state: StateId, blank: Sym }`.
- `InitConfig` deserialized via `serde` + `serde_yaml` / `serde_json` in `init.rs`.
- `fn parse_init_str(s: &str, format: InitFormat) -> Result<InitConfig>` and `fn load_from_paths(rules: &Path, init: &Path) -> Result<Machine>` (picks format from extension).
- `fn Machine::step(&mut self) -> StepResult` (`Applied { ... }` | `Halted { reason }`).
- `fn Machine::snapshot(&self) -> Snapshot` (serializable for WASM/JSON).
- `fn write_dot(&self, w: impl Write) -> Result<()>` — styled DOT (`DotStyle`: graph/node/edge defaults); one node per state; for each defined transition, edge `s -> s'` with label `"r -> w; L"` (Graphviz-escape quotes/backslashes).

**Validation errors** (context-rich, single `thiserror` enum):

- Unknown state column, duplicate `(read, state)`, malformed cell, init state not in table, tape char not in alphabet (optional warn vs error — default **error** for predictable diagrams).

**Tests** (no changes to user fixtures; fixtures in `crates/tm-core/tests/`):

- Parse golden CSV plus init as YAML and JSON.
- Known 3-state machine: N steps → expected tape string and head index.
- DOT snapshot test (normalized whitespace) for stable graph output.

## `tm-cli` commands

Binary [`crates/tm-cli/src/main.rs`](crates/tm-cli/src/main.rs) using `clap`:

| Command                                            | Purpose                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| `tm validate -d <DIR>` or `-r rules.csv -i <init>` | Parse + validate; `-d` uses `DIR/rules.csv` + `DIR/init.{yaml,yml,json}` |
| `tm dot … [-o out.dot]`                            | Write DOT to stdout or file (same load flags as validate)                |
| `tm run … [--max-steps N] [--trace]`               | Run until halt or cap; optional step trace on stderr                     |

Later: `tm serve` is **not** required for web if everything is WASM-local; keep files loadable via browser File API.

## Graphviz usage

- **v1**: emit DOT only; README documents `dot -Tsvg rules.dot -o graph.svg`.
- **Web diagram tab**: bundle **@hpcc-js/wasm** Graphviz (or `viz.js`) to layout DOT client-side into SVG — no server, fits “runs in browser” goal.
- Edge labels exactly: `"{read} -> {write}; {L|R}"` (multiple edges between same states allowed for different read symbols).

## Web UI (`web/`)

**Stack**: Vite + TypeScript, static CSS in [`web/src/style.css`](web/src/style.css), WASM from `tm-wasm` (wasm-pack build hooked in README or `package.json` script).

**UX (v1)**:

1. Load `rules.csv` + init file (`.yaml`, `.yml`, or `.json`; file inputs or drag-drop).
2. **Panels**: state diagram (SVG from DOT), tape view (cells around head, head marker), current state + step count + halted banner.
3. **Controls**: Play/Pause, Step, Reset, `STEPS_PER_SEC` number input (default e.g. `4`), optional max-steps guard.

**Animation loop**:

```text
intervalMs = 1000 / STEPS_PER_SEC
on tick: wasm.step(); if halted → pause; refresh snapshot → re-render tape + highlight edge in diagram if feasible
```

Use `requestAnimationFrame` only for smooth tape scrolling; step timing via `setInterval`/`setTimeout` with accumulated drift correction (simple v1: fixed interval is fine).

**WASM boundary** ([`crates/tm-wasm/src/lib.rs`](crates/tm-wasm/src/lib.rs)):

- `init_machine(rules_csv: &str, init_config: &str, init_format: InitFormat) -> Result<MachineHandle>` (web passes format from file extension or user choice)
- `step(handle) -> StepResultJson`
- `reset(handle)`
- `snapshot(handle) -> SnapshotJson`
- `dot(handle) -> String`

Serde types shared via `tm-core` with `feature = "serde"` to avoid duplicating schema.

```mermaid
sequenceDiagram
  participant User
  participant Web as Web_UI
  participant Wasm as tm_wasm
  participant Core as tm_core
  User->>Web: load CSV and init YAML or JSON
  Web->>Wasm: init_machine
  Wasm->>Core: parse and Machine::new
  loop each tick while playing
    Web->>Wasm: step
    Wasm->>Core: Machine::step
    Web->>Wasm: snapshot
    Web->>Web: render tape and SVG
  end
```

## Incremental delivery

| Phase          | Deliverable                                                                      | Status                                                                          |
| -------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **1**          | `tm-core` parse + step + tests; example CSV + init YAML/JSON; README format spec | **Done**                                                                        |
| **2**          | `tm-cli` validate/dot/run; example `dot` output                                  | **Done** (README `dot` invocations; optional checked-in `.dot` files not added) |
| **3**          | `tm-wasm` + minimal web loader, manual step, tape render                         | Not started                                                                     |
| **4**          | Play/pause + `STEPS_PER_SEC`; diagram tab with WASM Graphviz layout              | Not started                                                                     |
| **5** (polish) | URL hash or localStorage for last files; keyboard shortcuts; export run trace    | Not started                                                                     |

## Tooling and quality

- **Edition**: Rust 2021, `rustfmt` + `clippy -D warnings` in CI (GitHub Actions workflow optional in phase 2).
- **Licenses**: MIT OR Apache-2.0 ([`LICENSE-MIT`](LICENSE-MIT), [`LICENSE-APACHE`](LICENSE-APACHE)).
- **Docs**: README with CSV and init (YAML/JSON) format tables, `examples/` walkthrough, wasm build steps (`wasm-pack build --target web`).
- **Deps**: `serde`, `serde_yaml`, `serde_json` (init only; rules stay CSV).

## Risks / decisions (already chosen)

- **Rust + browser**: simulation in WASM; no backend required for animation.
- **Infinite tape**: `i32` head + `HashMap` — document overflow as out-of-scope for v1.
- **Non-determinism**: not supported; duplicate `(read, state)` cells are a parse error.

## Files to create first (phase 1–2)

- [`Cargo.toml`](Cargo.toml) workspace manifest
- [`crates/tm-core/Cargo.toml`](crates/tm-core/Cargo.toml), modules under `src/`
- [`crates/tm-cli/Cargo.toml`](crates/tm-cli/Cargo.toml)
- [`examples/...`](examples/) at least one working machine
- [`README.md`](README.md) with CSV and init (YAML/JSON) grammar and CLI examples

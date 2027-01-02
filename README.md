# turing-machine

[![ci](https://github.com/Isaac-DeFrain/turing-machine/actions/workflows/ci.yml/badge.svg)](https://github.com/Isaac-DeFrain/turing-machine/actions/workflows/ci.yml)
[![pages](https://github.com/Isaac-DeFrain/turing-machine/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Isaac-DeFrain/turing-machine/actions/workflows/deploy-pages.yml)

**Live demo:** [isaac-defrain.github.io/turing-machine/](https://isaac-defrain.github.io/turing-machine/)

![ui](/public/screenshot.png)

Deterministic single-tape Turing machine simulator:

- transition rules `.csv`
- initial config `.json` or `.yaml`
- Rust library (`tm-core`) and CLI (`tm`)
- browser UI (`web/`) stepping the machine via `tm-wasm` (WASM)

## CSV transition rules format

The first row is a header.
The first column represents the **tape symbols**, the possible symbols for the head to read.
Each remaining column header is a **state name** (any string without `,`).

Internally, states are assigned stable numeric ids in first-seen order (column headers left to right, then `nextState` labels as they appear in cells). The simulator keeps a two-way map between those ids and the string labels.

| Column (example) | Meaning                                                                |
| :--------------: | ---------------------------------------------------------------------- |
|       head       | Tape symbol for this row (one character); header name is ignored.      |
| `idle`, `2`, ... | Transition when the machine is in that state and reads the row symbol. |

A cell is either empty (no transition for that `(head, state)` pair) or:

```text
write|D|nextState
```

- `write` - one non-control Unicode character written at the head.
- `D` - `L` or `R` (move head left or right).
- `nextState` - state label (same vocabulary as column headers; must not contain `,`).

Whitespace around cell parts is trimmed. Duplicate head rows, duplicate state column names, or duplicate `(head, state)` transitions are errors.

### Example

[`examples/binary_add/rules.csv`](examples/binary_add/rules.csv):

```csv
head,a,b,c
0,1|R|b,1|R|c,1|R|a
1,0|L|b,0|L|c,0|R|a
```

## Init format (YAML or JSON)

Both formats deserialize to the same schema. With `-i`, the file extension must be `.yaml`, `.yml`, or `.json`.

| Field   | Type              | Required | Notes                                                                  |
| ------- | ----------------- | -------- | ---------------------------------------------------------------------- |
| `state` | string or integer | yes      | Initial state label (must appear in the rules); `1` is `"1"`.          |
| `tape`  | string or object  | yes      | Initial tape (see below). Index `0` is always the cell under the head. |

Implicit tape cells use U+0000 (`\0`) internally. In rules CSV, `_` in the read column or as a write symbol denotes that blank.

**Tape forms** (YAML or JSON):

- **Linear** — `"1011"` places symbols at indices `0..` with the head on index `0`.
- **Head marker** — `"10|11"` uses `|` to mark the head cell; text before `|` sits at negative indices, text after from index `0`, with the head on `0`.
- **Head marker with repeats** — `"xy<abc|def>01"`: optional prefix `xy` is the left `repeat`, `<abc|def>` is the finite left/right segments around the head, optional suffix `01` is the right `repeat`.
- **Split object** — `left` / `right` keys with the same layout as the split string.
- **Repeating sides** — set `repeat` (and optional `segment`) only under nested `left:` / `right:` objects; patterns tile infinitely beyond any finite segment (or from the head when only `repeat` is set). A side may also be a plain string for a finite segment only (see [`examples/rule_110/init.yaml`](examples/rule_110/init.yaml)).

```yaml
tape:
  left: aacb
  right: adccad
```

```yaml
tape: "xy<abc|def>01"
```

is equivalent to

```yaml
tape:
  left:
    segment: abc
    repeat: xy
  right:
    segment: def
    repeat: "01"
```

## Machine file (`.tm`, YAML)

A single manifest can point at a rules CSV and either embed init fields or reference an init file.
Paths in `rules` and path-form `init` are resolved relative to the `.tm` file’s directory.

```yaml
rules: rules.csv
init:
  state: "a"
  tape: "10|11"
```

Or reference existing init/rules files:

```yaml
rules: rules.csv
init: init.yaml
```

CLI: `cargo run -p tm-cli -- validate -f examples/binary_add/binary_add.tm`

## Bundled Examples

Each example generated from `just examples` has:

- `{name}.tm`
- `rules.csv`
- `init.json` / `init.yaml`
- `{name}.dot` / `{name}.svg`

| Directory                                                | States (approx.) | Run length (steps) | Notes                                                         |
| -------------------------------------------------------- | :--------------: | :----------------: | ------------------------------------------------------------- |
| [`examples/binary_add/`](examples/binary_add/)           |        3         |         8          | Add two binary integers on the tape                           |
| [`examples/busy_beaver_2/`](examples/busy_beaver_2/)     |        3         |         6          | Classic 2-state busy beaver: 6 steps, four `1`s               |
| [`examples/busy_beaver_3/`](examples/busy_beaver_3/)     |        4         |         14         | Classic 3-state busy beaver: 14 steps, six `1`s               |
| [`examples/parity/`](examples/parity/)                   |        2         |         6          | Parity of `0`/`1` run; halts on blank `_`                     |
| [`examples/bit_flip/`](examples/bit_flip/)               |        2         |         5          | Complement every bit until blank                              |
| [`examples/unary_increment/`](examples/unary_increment/) |        2         |         4          | Append one `1` to a unary block                               |
| [`examples/erase_ones/`](examples/erase_ones/)           |        2         |         4          | Write `0` over each `1` while scanning right                  |
| [`examples/find_double_one/`](examples/find_double_one/) |        3         |         5          | Detect substring `11`                                         |
| [`examples/mod3_counter/`](examples/mod3_counter/)       |        3         |         5          | Unary counter modulo 3 (triangle of states)                   |
| [`examples/rule_110/`](examples/rule_110/)               |        4         |         -          | Rule 110–style machine with repeating tape sides; non-halting |

### Example transition diagrams

#### [`binary_add`](examples/binary_add)

![binary_add state diagram](examples/binary_add/binary_add.svg)

#### [`mod3_counter`](examples/mod3_counter/)

![mod3_counter state diagram](examples/mod3_counter/mod3_counter.svg)

#### [`rule_110`](examples/rule_110/)

![rule_110 state diagram](examples/rule_110/rule_110.svg)

## Semantics

- **Tape**: sparse `i32 → symbol` map; unwritten cells are blank.
- **Step**:
  - at `(state, sym)`
  - apply the matching transition to
    - write symbol
    - move `head`
    - update `state`
- **Halt**: if no transition is defined for the current `(state, sym)`, the machine stops.

```mermaid
flowchart LR
  subgraph Inputs
    subgraph InitRules
      Rules[rules.csv]
      Init[init.yaml or init.json]
    end
    Manifest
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

  Rules --> Parse
  Init --> Parse
  Manifest --> Parse
  Parse --> TM
  TM --> Step
  TM --> DOT
  TM --> WASM
  WASM --> Web
  DOT --> CLI
  Step --> CLI
```

## Graphviz DOT

`tm-core` emits a styled `digraph` (Helvetica, light fills, curved spline edges): one node per state, edges labeled `{read} → {write}; L` or `R`, and (from init) a labeled start node (tape symbol under the head) with an entry arrow to the initial state, highlighted in green.

The `dot` subcommand loads rules and init like `run` and `validate`. With `-o DIR`, it creates `DIR` if needed and writes `DIR/{name}.dot`, where `{name}` is the last path segment of `DIR` (for example `-o graph` → `graph/graph.dot`). With `--svg`, it also runs Graphviz `dot -Tsvg` to write `DIR/{name}.svg` (`--svg` requires `-o`). Without `-o`, DOT is written to stdout.

Graphviz `dot` must be on `PATH` for `--svg` (included in `nix develop`).

```bash
cargo run -p tm-cli -- dot -r examples/binary_add/rules.csv -i examples/binary_add/init.yaml -o graph --svg
cargo run -p tm-cli -- dot -r examples/binary_add/rules.csv -i examples/binary_add/init.yaml
```

## Crate layout

| Crate / path | Role                                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `tm-core`    | Library: rules CSV, init YAML/JSON, `.tm` manifests; `Machine` (`step`, `undo`, snapshots); `symbol_state_table`; Graphviz `write_dot`  |
| `tm-cli`     | Binary `tm`: `validate`, `dot`, `run`; load with `-f` manifest, `-d` folder, or `-r` / `-i`                                             |
| `tm-wasm`    | `WasmMachine` (`wasm-bindgen`): same stepping API as core, plus JSON snapshots, `tape_render`, `dot` / `dotWithIds`, `fromTm`           |
| `web/`       | Vite + React UI over `web/pkg/`: examples, manifests, step / rewind, symbol state table, client-side transition diagram (Graphviz WASM) |

### Browser UI (`web/`)

From `nix develop` (provides `nodejs`, `lld` / `wasm-ld`, and `wasm-pack`):

```bash
just install      # npm install in web/
just web-dev      # initial WASM build, then Vite (+ cargo-watch rebuilds web/pkg/ on Rust edits)
just web-release  # WASM + static site in web/dist/ (see BASE_PATH below)
just web-preview  # vite preview of web/dist/
```

For a local build that matches GitHub Pages, set the Vite base path before `web-release`:

```bash
BASE_PATH=/turing-machine/ just web-release
just web-preview
```

Load rules and init, or choose a **machine folder** containing one `.tm` manifest and the files it references (e.g. `examples/busy_beaver_3/`), or use **Load example** for a one-click demo. While a simulation is running, collapsing the load panel (**Hide**) keeps **Load example** visible so you can switch bundled demos; **Show** still exposes every load option. **Play** / **Pause** runs forward at `STEPS_PER_SEC` (default 4; **Space**); **Rewind** / **Pause** runs backward at the same rate (**Shift+Space**); **Step** advances once (**Enter**); **Back** undoes one step (**Shift+Enter**); **Reset** restores the initial configuration. Playback stops on halt, error, rewind, or reset.

The **symbol state table** mirrors the rules CSV: rows are tape symbols under the head, columns are states, cells show `write|D|nextState` with `D` as `L` or `R` (empty cells mean no transition). The active `(head symbol, current state)` cell is highlighted while you step or rewind.

The **transition diagram** is laid out in the browser from `WasmMachine::dotWithIds()` via `@hpcc-js/wasm-graphviz` (same DOT as `tm dot`; checked-in `examples/*/*.svg` use the CLI Graphviz binary). Stable DOT `id`s drive CSS highlighting: initial state (green), current state (cyan), last applied transition (orange), and the symbol under the head in the small box at `{ rank=min }`.

## CLI

Subcommands: `validate`, `dot`, `run`. Load a machine with `-f` / `--tm` manifest, `-d` / `--dir` (`rules.csv` + `init.yaml` / `init.yml` / `init.json`), or `-r` / `--rules` with `-i` / `--init`. `run` also accepts `--max-steps` and `--trace`.

```bash
cargo run -p tm-cli -- validate -d examples/binary_add/
cargo run -p tm-cli -- dot -d examples/binary_add/ -o graph --svg
cargo run -p tm-cli -- run -d examples/binary_add/ --trace
cargo run -p tm-cli -- validate -r examples/binary_add/rules.csv -i examples/binary_add/init.yaml
```

After `cargo build -p tm-cli`, the binary is `target/debug/tm` (or `target/release/tm` with `--release`).

## Development

With Nix ([`flake.nix`](flake.nix) uses `nixos-unstable`, pins Rust with [`rust-toolchain.toml`](rust-toolchain.toml), and supports `aarch64-darwin`, `aarch64-linux`, and `x86_64-linux`):

```bash
nix develop
just
```

`just ci` builds the WASM bindings, then runs format checks, Clippy, `cargo machete`, shell and Nix lint, TypeScript check, `nix flake check --all-systems`, and Rust + web tests. GitHub Actions runs the same pipeline after `just install` (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

On `main` pushes, CI also builds `web/dist/` with `BASE_PATH=/turing-machine/` and uploads a `pages-dist` artifact. When CI succeeds, [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) downloads that artifact and publishes to GitHub Pages. One-time repo setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Without Nix, install [just](https://github.com/casey/just) and Graphviz `dot` yourself, then the same `just` commands work from the repo root.

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT) at your option.

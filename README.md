# turing-machine

Deterministic single-tape Turing machine simulator:

- transition rules in CSV
- initial configuration in YAML or JSON
- rust core for CLI
- WASM for browser front ends

## CSV rules format

The first row is a header. The first column (any header name) is the **read/head symbol** for each row. Each remaining column header is a **state name** (any string without `,`).

Internally, states are assigned stable numeric ids in first-seen order (column headers left to right, then `nextState` labels as they appear in cells). The simulator keeps a two-way map between those ids and the string labels.

| Column (example) | Meaning                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| (head)           | Tape symbol for this row (one character); header name is ignored.      |
| `idle`, `2`, …   | Transition when the machine is in that state and reads the row symbol. |

Each data row starts with the **read/head symbol** for that row. A cell is either empty (no transition for that `(head, state)` pair) or:

```text
write|D|nextState
```

- `write` — one Unicode character written at the head.
- `D` — `L` or `R` (move head left or right).
- `nextState` — state label (same vocabulary as column headers; must not contain `,`).

Whitespace around cell parts is trimmed. Duplicate head rows, duplicate state column names, or duplicate `(head, state)` transitions are errors.

### Example

[`examples/binary_add/rules.csv`](examples/binary_add/rules.csv):

```csv
head,a,b,c
0,1|R|b,1|R|c,1|R|a
1,0|L|b,0|L|c,0|R|a
```

## Init format (YAML or JSON)

Both formats deserialize to the same schema:

| Field   | Type              | Required | Notes                                                                         |
| ------- | ----------------- | -------- | ----------------------------------------------------------------------------- |
| `state` | string            | yes      | Initial state label (must appear in the rules).                               |
| `tape`  | string or object  | yes      | Initial tape (see below). Index `0` is always the cell under the head.        |
| `blank` | string (one char) | no       | Default `_`. Implicit tape cells use this symbol.                             |

**Tape forms** (YAML or JSON):

- **Linear** — `"1011"` places symbols at indices `0..` with the head on index `0`.
- **Split string** — `"aacb|adccad"` places `aacb` on negative indices (`-len..-1`), `adccad` from `0`, head on `0`.
- **Split object** — `left` / `right` keys with the same layout as the split string.
- **Repeating sides** — `left-repeat` / `right-repeat` supply patterns that tile infinitely beyond any finite `left` / `right` segment (or from the head when only repeat keys are set).

### YAML example

[`examples/binary_add/init.yaml`](examples/binary_add/init.yaml):

```yaml
state: "a"
tape: "1011"
blank: "_"
```

### JSON example

[`examples/binary_add/init.json`](examples/binary_add/init.json):

```json
{
  "state": "a",
  "tape": "1011",
  "blank": "_"
}
```

## Semantics

- **Tape**: sparse `i32 → symbol` map; unwritten cells behave as `blank`.
- **Step**: at `(state, symbol under head)`, apply the matching transition: write, move, change state.
- **Halt**: if no transition is defined for the current `(state, symbol)`, the machine stops.

Tape characters in the init string must appear as read/head symbols in the CSV (except the blank symbol).

## Crate layout

| Crate     | Role                                |
| --------- | ----------------------------------- |
| `tm-core` | Parsing, `Machine::step`, snapshots |

CLI (`tm-cli`), WASM (`tm-wasm`), and the web UI are planned in later phases.

## Development

With Nix (flake uses `nixos-unstable` and `flake-utils` default systems):

```bash
nix develop
nix build
nix flake check --all-systems
```

Or plain Cargo:

```bash
cargo test
cargo fmt --all
cargo clippy --all-targets -- -D warnings
```

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT) at your option.

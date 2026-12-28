default:
    @just --list

# Build workspace crates (includes `tm` CLI).
build:
    cargo build --workspace

# Format check, Clippy (warnings denied), and shell script lint/format.
lint:
    cargo fmt --all -- --check
    cargo clippy --all-targets --all-features -- -D warnings
    cargo machete
    shellcheck scripts/*.sh
    shfmt -d -i 2 -bn -ci scripts

test:
    cargo test --workspace

# WASM bindings for the browser
web:
    rustup target add wasm32-unknown-unknown
    wasm-pack build crates/tm-wasm --target web

# Graphviz DOT + SVG for each `examples/*` machine under `svg/<name>/`.
examples:
    ./scripts/generate-example-svgs.sh

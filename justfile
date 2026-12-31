[private]
default:
    @just --list

# Build workspace crates (includes `tm` CLI).
build:
    cargo build --workspace

# Web TypeScript (`npm run check`) and Nix flake checks (all default systems).
check:
    cd web && npm run check
    nix flake check --all-systems

# Format check, Clippy (warnings denied), and shell script lint/format.
lint:
    cargo fmt --all -- --check
    cargo clippy --all-targets --all-features -- -D warnings
    cargo machete
    shellcheck scripts/*.sh
    shfmt -d -i 2 -bn -ci scripts

# Run all tests.
test:
    cargo test --workspace
    cd web && npm test

# WASM bindings for the browser (`web/pkg/`).
web:
    rustup target add wasm32-unknown-unknown
    wasm-pack build crates/tm-wasm --target web --out-dir ../../web/pkg

# Install Node dependencies for `web/`.
install:
    cd web && npm install

# Build WASM pkg then run the Vite dev server (requires Node in the environment).
web-dev: web install
    cd web && npm run dev

# Graphviz DOT + SVG beside each machine under `examples/<name>/`.
examples:
    ./scripts/generate-example-svgs.sh

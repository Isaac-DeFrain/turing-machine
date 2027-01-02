set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

[private]
default:
    @just --list

# Build rust crates.
build:
    cargo build --workspace

# Run `target/debug/tm` or `target/release/tm`.
tm *ARGS:
    ./scripts/exec-tm.sh debug {{ ARGS }}

# TypeScript and nix flake checks.
[private]
check: web-check
    nix flake check --all-systems

[private]
check-ci: web-check
    nix flake check

# Format check, clippy, shell and Nix lint, and knip.
lint: lint-ci
    just web-knip

[private]
lint-ci: fmt-check
    cargo clippy --all-targets --all-features -- -D warnings
    cargo machete
    shellcheck scripts/*.sh
    statix check flake.nix
    deadnix --fail flake.nix

[private]
web-knip:
    cd web && node_modules/.bin/knip

# Run all tests.
test:
    cargo test --workspace
    just web-test

# Typecheck `web/` (no emit).
[private]
web-check:
    cd web && node_modules/.bin/tsc -b

# Vitest for `web/`.
[private]
web-test:
    cd web && node_modules/.bin/vitest run

# WASM bindings for the browser (`web/pkg/`).
[private]
wasm:
    wasm-pack build crates/tm-wasm --target web --out-dir ../../web/pkg

# Install Node dependencies for `web/`.
install:
    cd web && npm install

# Vite dev server; cargo-watch rebuilds web/pkg/ when tm-core or tm-wasm change.
web-dev: wasm install
    ./scripts/web-dev.sh

# Production static site in `web/dist/`.
[private]
web-build: web-check
    cd web && node_modules/.bin/vite build

# WASM + production build. Set `BASE_PATH=/turing-machine/` for GitHub Pages.
[private]
web-release: wasm web-build

# Preview production build from `web/dist/`.
[private]
web-preview:
    cd web && node_modules/.bin/vite preview

# Vitest in watch mode.
[private]
web-test-watch:
    cd web && node_modules/.bin/vitest

# Check Prettier (web, README, plan docs).
[private]
web-fmt-check:
    cd web && node_modules/.bin/prettier --check .. --ignore-path ../.prettierignore

# Verify formatters without writing (just, Rust, shell, Nix, Prettier).
[private]
fmt-check:
    just --unstable --fmt --check
    cargo fmt --all -- --check
    shfmt -d -i 2 -bn -ci scripts
    nixfmt --check flake.nix
    just web-fmt-check

# Apply formatters (just, Rust, shell, Nix, Prettier).
fmt:
    just --unstable --fmt
    cargo fmt --all
    shfmt -w -i 2 -bn -ci scripts
    nix fmt
    cd web && node_modules/.bin/prettier --write .. --ignore-path ../.prettierignore

# Everything CI should run.
ci: wasm lint-ci check-ci test

# Rust tests with core/wasm debug logs.
[private]
test-debug:
    RUST_LOG=tm_core=debug,tm_wasm=debug cargo test --workspace -- --nocapture

# Run the CLI against an example machine.
# run name="busy_beaver_3" *args:
#     RUST_LOG=tm_core=debug,tm_wasm=debug cargo run -p tm-cli -- run -f examples/{{ name }}/{{ name }}.tm {{ args }}

# Graphviz DOT + SVG beside each machine under `examples/<name>/`.
examples:
    ./scripts/generate-example-svgs.sh

# Validate every bundled example.
validate:
    ./scripts/validate-example-manifests.sh

# Remove build outputs.
clean:
    cargo clean
    rm -rf web/pkg web/dist

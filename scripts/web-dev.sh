#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${root}"

wasm_pack=(wasm-pack build crates/tm-wasm --target web --out-dir ../../web/pkg)

cargo_watch_pid=""
cleanup() {
  if [[ -n "${cargo_watch_pid}" ]]; then
    kill "${cargo_watch_pid}" 2>/dev/null || true
    wait "${cargo_watch_pid}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "web-dev: watching tm-core / tm-wasm → web/pkg/ (cargo watch)…" >&2
cargo watch \
  -w crates/tm-core/src \
  -w crates/tm-wasm/src \
  -w crates/tm-core/Cargo.toml \
  -w crates/tm-wasm/Cargo.toml \
  -w Cargo.toml \
  -s "${wasm_pack[*]}" &
cargo_watch_pid=$!

cd web
exec node_modules/.bin/vite

#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${root}"

profile="${1:-debug}"
shift

if [[ "${1:-}" == -- ]]; then
  shift
fi

if [[ "${1:-}" == --r || "${1:-}" == -r ]]; then
  profile=release
  shift
fi

target="${CARGO_TARGET_DIR:-${root}/target}"
bin="${target}/${profile}/tm"
if [[ ! -x "${bin}" ]]; then
  if [[ "${profile}" == release ]]; then
    cargo build -p tm-cli --release
  else
    cargo build -p tm-cli
  fi
fi

exec "${bin}" "$@"

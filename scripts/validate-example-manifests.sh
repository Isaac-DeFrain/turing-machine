#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${root}"

shopt -s nullglob
tms=(examples/*/*.tm)
if ((${#tms[@]} == 0)); then
  echo "No .tm files under examples/*/" >&2
  exit 1
fi

echo "Checking ${#tms[@]} manifest(s)"
failed=0
for tm in "${tms[@]}"; do
  printf '  - %s ... ' "$(basename "${tm}")"
  if out="$(cargo run -q -p tm-cli -- validate -f "${tm}" 2>&1)"; then
    echo "ok"
  else
    echo "FAILED"
    printf '%s\n' "${out}" >&2
    failed=$((failed + 1))
  fi
done

if ((failed > 0)); then
  echo "FAIL: ${failed} of ${#tms[@]} failed" >&2
  exit 1
fi

echo "ALL ${#tms[@]} ok"

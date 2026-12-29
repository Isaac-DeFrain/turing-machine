#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${root}"

shopt -s nullglob
examples=(examples/*/)
if ((${#examples[@]} == 0)); then
  echo "generate-example-svgs: no directories under examples/" >&2
  exit 1
fi

for example in "${examples[@]}"; do
  name="$(basename "${example}")"
  out="examples/${name}"
  printf 'tm dot -d %s -o %s --svg\n' "${example}" "${out}"
  cargo run -p tm-cli --quiet -- dot -d "${example}" -o "${out}" --svg
done

#!/usr/bin/env bash
set -euo pipefail

output=$(find fixtures/go failures/compile -type f -name '*.go' -print0 | xargs -0 gofmt -d)
if [[ -n "$output" ]]; then
  printf '%s\n' "$output" >&2
  exit 1
fi

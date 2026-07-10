#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$root/.cache/go-build" "$root/.cache/go-mod"
compile_log="$root/.cache/controlled-compile.log"

if (
  cd "$root/failures/compile"
  GOCACHE="$root/.cache/go-build" GOMODCACHE="$root/.cache/go-mod" \
    go build -o "$root/.cache/controlled-compile" .
) >"$compile_log" 2>&1; then
  echo "compile fixture unexpectedly succeeded" >&2
  exit 1
fi

if ! grep -q 'undefined: intentionalCompileFailure' "$compile_log"; then
  echo "compile fixture did not emit its stable sentinel" >&2
  exit 1
fi

noisy_log="$root/.cache/noisy-install.log"
if NPM_CONFIG_CACHE="$root/.cache/npm" \
  npm --prefix "$root/failures/noisy" ci >"$noisy_log" 2>&1; then
  echo "noisy fixture unexpectedly succeeded" >&2
  exit 1
fi
line_count=$(grep -c '^minato-noisy-line-' "$noisy_log" || true)
if [[ "$line_count" != "240" ]]; then
  echo "noisy fixture postinstall emitted $line_count sentinel lines, expected 240" >&2
  exit 1
fi
if ! grep -q '^minato-noisy-failure: intentional bounded build failure$' "$noisy_log"; then
  echo "noisy fixture did not emit its stable failure sentinel" >&2
  exit 1
fi

echo "controlled failure fixtures are valid"

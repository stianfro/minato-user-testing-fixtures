#!/usr/bin/env bash
set -euo pipefail

if (($# < 2)); then
  echo "usage: smoke_process.sh EXPECTED_VERSION COMMAND..." >&2
  exit 2
fi

expected_version=$1
shift
root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$root/.cache"
log="$root/.cache/process-smoke-$expected_version.log"
port=$(python3 - <<'PY'
import socket

with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    print(listener.getsockname()[1])
PY
)

PORT="$port" "$@" >"$log" 2>&1 &
pid=$!

cleanup() {
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT

ready=0
for _ in $(seq 1 40); do
  if curl --fail --silent --show-error "http://127.0.0.1:$port/healthz" \
    | jq --exit-status '.status == "ok"' >/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$pid" 2>/dev/null; then
    break
  fi
  sleep 0.25
done

if [[ "$ready" != "1" ]]; then
  cat "$log" >&2
  echo "process did not become healthy" >&2
  exit 1
fi

curl --fail --silent --show-error "http://127.0.0.1:$port/version" \
  | jq --exit-status --arg expected "$expected_version" '.version == $expected' >/dev/null
echo "process smoke passed: $expected_version"

#!/usr/bin/env bash
set -euo pipefail

if (($# != 2)); then
  echo "usage: smoke_image.sh EXPECTED_VERSION IMAGE" >&2
  exit 2
fi

expected_version=$1
image=$2
container=$(docker run --detach --rm --publish 127.0.0.1::8080 "$image")

cleanup() {
  docker rm --force "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

mapping=$(docker port "$container" 8080/tcp)
port=${mapping##*:}
ready=0
for _ in $(seq 1 40); do
  if curl --fail --silent --show-error "http://127.0.0.1:$port/healthz" \
    | jq --exit-status '.status == "ok"' >/dev/null; then
    ready=1
    break
  fi
  sleep 0.25
done

if [[ "$ready" != "1" ]]; then
  docker logs "$container" >&2 || true
  echo "image did not become healthy" >&2
  exit 1
fi

curl --fail --silent --show-error "http://127.0.0.1:$port/fixture-version" \
  | jq --exit-status --arg expected "$expected_version" '.version == $expected' >/dev/null
echo "image smoke passed: $image"

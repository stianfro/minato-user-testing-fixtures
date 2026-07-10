#!/usr/bin/env bash
set -euo pipefail

found=0
while IFS= read -r -d '' file; do
  found=1
  yq eval '.' "$file" >/dev/null
  printf 'valid yaml: %s\n' "$file"
done < <(find . \( -path './.git' -o -path './.cache' -o -name node_modules -o -name target -o -name bin -o -name obj \) -prune -o \( -name '*.yaml' -o -name '*.yml' \) -type f -print0)

if ((found == 0)); then
  echo "No YAML files found" >&2
  exit 1
fi

yq eval --exit-status '.schemaVersion == 1 and (.fixtures | length == 12)' fixtures/catalog.yaml >/dev/null
echo "fixture catalog contract is valid"

while IFS= read -r -d '' file; do
  yq --input-format=toml --output-format=json eval '.' "$file" >/dev/null
  printf 'valid toml: %s\n' "$file"
done < <(find . \( -path './.git' -o -path './.cache' -o -name node_modules -o -name target -o -name bin -o -name obj \) -prune -o -name '*.toml' -type f -print0)

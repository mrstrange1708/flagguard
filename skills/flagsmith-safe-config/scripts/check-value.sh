#!/usr/bin/env bash
# Usage: check-value.sh <feature> <new-value> [current-value]
# Prints one line. Exit 0 = safe to write, 1 = rejected, 2 = usage error.
# Uses the feature's JSON Schema from flagguard.rules.json when there is one; otherwise requires
# a structured value to keep the same keys and types as the current value.
set -euo pipefail
[[ $# -ge 2 ]] || { echo "usage: check-value.sh <feature> <new-value> [current-value]" >&2; exit 2; }
feature=$1 value=$2 current=${3-}
rules=${FLAGGUARD_RULES:-flagguard.rules.json}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Parse with JSON.parse, the parser apps use, on the exact text that will be written.
is_json() { printf '%s' "$1" | node -e 'JSON.parse(require("fs").readFileSync(0, "utf8"))' 2>/dev/null; }

if [[ -f $rules ]] && jq -e --arg f "$feature" 'has($f)' "$rules" >/dev/null; then
  jq --arg f "$feature" '.[$f]' "$rules" >"$tmp/schema.json"
  if [[ $(jq -r '.type // ""' "$tmp/schema.json") == string ]]; then
    printf '%s' "$value" | jq -Rs . >"$tmp/value.json"
  elif is_json "$value"; then
    printf '%s' "$value" >"$tmp/value.json"
  else
    echo "REJECT: not valid JSON"
    exit 1
  fi
  if out=$(npx -y ajv-cli@5.0.0 validate -s "$tmp/schema.json" -d "$tmp/value.json" --all-errors --errors=text 2>&1); then
    echo "OK: matches the $feature rule in $rules"
  else
    echo "REJECT: $(printf '%s' "$out" | grep -v ' invalid$' | tr '\n' ' ')"
    exit 1
  fi
elif [[ -n $current ]] && is_json "$current" && printf '%s' "$current" | jq -e 'type == "object" or type == "array"' >/dev/null 2>&1; then
  shape='[paths(scalars) as $p | [$p, (getpath($p) | type)]]'
  is_json "$value" || { echo "REJECT: not valid JSON"; exit 1; }
  if [[ $(printf '%s' "$value" | jq -c "$shape") == "$(printf '%s' "$current" | jq -c "$shape")" ]]; then
    echo "OK: no rule; same keys and types as the current value"
  else
    echo "REJECT: no rule, and keys or types differ from the current value"
    exit 1
  fi
else
  echo "OK: no rule and the value is not structured; nothing to check"
fi

---
name: flagsmith-safe-config
description: Safely change or repair a Flagsmith remote config value (JSON, string or number) with the Flagsmith CLI. Validates the new value against its JSON Schema rule (flagguard.rules.json) or the current value's shape, shows an old→new diff, gets human approval before any production write, applies it to every target that needs it, verifies, and leaves a rollback command. Use when asked to update, edit, bump, fix or roll back a flag's value or config, or when `flagguard check` reports invalid values.
license: MIT
compatibility: Needs the `flagsmith` CLI v2+, `jq`, and `npx` (Node 18+). Works with Flagsmith Cloud and self-hosted.
---

# Safe remote config change

A bad remote config value ships to every user instantly. This skill makes sure it never does: nothing is
written until the value passes its rule, and nothing touches production until a human says yes.

## 0. Context (once)

```bash
flagsmith config                      # shows API, project, environment and where each came from
```
If project or environment show `default` and there is no `flagsmith.json`, pass `-p <project>` and
`-e <environment key>` on every command below. Self-hosted: `FLAGSMITH_API_URL=https://host` and the key in
`FLAGSMITH_API_KEY_<host_port>` (e.g. `FLAGSMITH_API_KEY_localhost_8000`). Always add `--no-input`.

List environments only if the user did not name one:
```bash
flagsmith environment list --jq '.[] | "\(.name) \(.api_key)"'
```

## 1. Read only what you need

```bash
flagsmith flag get <feature> -e <env> --jq '.value'                 # default value
flagsmith flag list -e <env> --jq '.[] | select(.feature=="<feature>") | .segment_overrides'
flagsmith flag get <feature> -e <env> --segment <name> --jq '.value' # each override, only if count > 0
```
Save each current value: it is the rollback value. Never print whole flag lists.

## 2. Build and check the new value

Change only the keys the user asked for. Keep everything else exactly as it was:
```bash
NEW=$(printf '%s' "$CURRENT" | jq -c '.max_items = 20')
```
Then check it (run from the repo root so `flagguard.rules.json` is found):
```bash
scripts/check-value.sh <feature> "$NEW" "$CURRENT"
```
- `OK:` continue.
- `REJECT:` stop. Tell the user the reason and suggest a value that passes. Never write a rejected value,
  even if the user insists; offer to change the rule in `flagguard.rules.json` in a reviewed PR instead.

## 3. Approval gate

For an environment whose name contains `prod` (any case), or when unsure, show exactly this and wait:
```
<feature> · <environment> · <default | segment: name>
- <current>
+ <new>
check: <OK line>
rollback: flagsmith flag update <feature> -e <env> [--segment <name>] --value '<current>' --type string --no-input --yes
Apply? (yes/no)
```
Only an explicit "yes" from the human continues. Non-production environments need no approval, but
apply there first when the user asked for both, and verify before asking about production.

## 4. Apply, then verify

```bash
flagsmith flag update <feature> -e <env> [--segment <name>] --value "$NEW" --type string --no-input --yes --jq '.value'
flagsmith flag get <feature> -e <env> [--segment <name>] --jq '.value'
```
`--yes` answers the CLI's own write confirmation. Pass it only after step 3 approved this exact change
(or the environment is not production).
Use `--type string` for JSON and text values; `--type integer` / `boolean` only when the flag already
has that type. The read-back must equal `$NEW`. If it does not, run the rollback command and report.

## 5. Repair mode (when values are already invalid)

```bash
pnpm flagguard check --json     # in a FlagGuard checkout → {"checked":N,"failed":[...]}
```
For each failed entry, run steps 1–4 with the smallest change that makes it pass (often restoring the
last valid value). Production approval still applies.

## 6. Report

One short block: what changed where (old → new), the check result, and the rollback command(s).
If FlagGuard is running, it records the change on its dashboard; mention that, do not duplicate it.

## Rules

- One feature at a time. Never bulk-edit values across features.
- Never delete flags, segments or overrides in this workflow.
- Never edit `flagguard.rules.json` to make a value pass without the user explicitly asking.
- Prefer `--jq` over reading full JSON; it keeps output, and tokens, small.

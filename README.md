# FlagGuard

**Schema validation and automatic rollback for Flagsmith remote config.**

🎬 **[Demo video (2:40)](https://drive.google.com/file/d/18bxMQ04IvGlsT_6KDOUFUONMW5-T995m/view?usp=sharing)**: a typo takes a shop down on sale night, then the same night with FlagGuard running

🌐 **[flagguard.vercel.app](https://flagguard.vercel.app)**: try the rule engine in your browser (break the checkout, then switch FlagGuard off)

Every time someone changes a flag value in Flagsmith (from the dashboard, the API, the CLI, Terraform or an
AI agent through the MCP server), FlagGuard checks it against a JSON Schema in your repo. If the value is
invalid, FlagGuard puts the last valid value back within seconds and tells your team in Slack or Discord.

![FlagGuard dashboard](docs/dashboard.png)

## The problem

Remote config is code that skips code review. One missing comma or one wrong type in a JSON value, and
every app that reads it breaks at the same moment.

This is a long-standing request on Flagsmith: [**#3457 Feature Value Validation Settings**](https://github.com/Flagsmith/flagsmith/issues/3457)
asks for regex and JSON/YAML validation of values, and the maintainers suggested JSON Schema. Today the
dashboard has a syntax check ([#4043](https://github.com/Flagsmith/flagsmith/pull/4043)), but:

| Gap | Example |
|---|---|
| It's a warning, not a block | "Are you sure you wish to save?" → **Save** |
| Syntax only, not meaning | `{"max_items": "ten"}` is valid JSON, and it still crashes the app |
| Dashboard only | API, CLI, Terraform, MCP and AI-agent changes skip it entirely |
| Nothing after the save | No rollback, no alert |

FlagGuard closes these gaps without changing Flagsmith. It runs next to your self-hosted Flagsmith and
uses only public APIs.

## How it works

```
 Someone saves {"max_items":"ten"} in Flagsmith (dashboard, API, CLI, agent…)
        │ environment webhook (HMAC-signed)
        ▼
 FlagGuard ── checks the value against flagguard.rules.json (JSON Schema)
    ├─ ✅ valid   → remembered as the last good value
    └─ ❌ invalid → rolled back through the Admin API, alert to Slack / Discord,
                   shown on the dashboard with the reason
 flagguard check ── the same rules in CI: fails the build if any live value is invalid
```

It covers **environment defaults, segment overrides and A/B test variants**.

## Quick start (about 3 minutes)

Needs Docker, Node 22.18+ and pnpm.

```bash
git clone https://github.com/mrstrange1708/flagguard && cd flagguard
pnpm install
pnpm demo
```

`pnpm demo` starts self-hosted Flagsmith, seeds a demo project (a JSON `checkout_config`, a `promo_code`
A/B test, a `premium` segment override and the webhook), writes the keys to `.env`, and starts FlagGuard.

| | URL |
|---|---|
| FlagGuard dashboard | http://localhost:3000 |
| Demo shop (reads the flags with the Flagsmith JS SDK) | http://localhost:3000/demo · premium customers: `/demo?plan=premium` |
| Flagsmith | http://localhost:8000 · `admin@flagguard.dev` / `Tq7!mangoRiver42` |

| Without FlagGuard (`FLAGGUARD_MODE=monitor`) | With FlagGuard |
|---|---|
| ![Checkout down](docs/demo-crash.png) | Rolled back in seconds, checkout stays up (dashboard above) |

**Try it:** in Flagsmith, open `checkout_config` in Production and change `"max_items": 10` to
`"max_items": "ten"`. Within a couple of seconds it's back to `10`, the dashboard shows why, and the shop never
breaks. Set `FLAGGUARD_MODE=monitor` in `.env` and run `docker compose up -d` to see what happens without
the rollback: the shop goes down.

## Rules

`flagguard.rules.json` maps a feature name to a [JSON Schema](https://json-schema.org). Features without a
rule are ignored.

```json
{
  "checkout_config": {
    "type": "object",
    "required": ["currency", "max_items"],
    "properties": {
      "currency": { "enum": ["INR", "USD", "EUR"] },
      "max_items": { "type": "integer", "minimum": 1, "maximum": 100 }
    },
    "additionalProperties": false
  },
  "promo_code": { "type": "string", "pattern": "^[A-Z0-9]{4,12}$" }
}
```

A rule with `"type": "string"` checks the raw text (use `pattern` for regex). Any other rule expects the value to
be JSON. Keep the file in your app's repo, so rule changes get reviewed like code.

## Use it with your own Flagsmith

1. Create an organisation API key in Flagsmith (Organisation settings → API Keys).
2. Put the keys in `.env`:
   ```bash
   FLAGSMITH_API_URL=https://flagsmith.example.com/api/v1
   FLAGSMITH_ADMIN_KEY=...
   FLAGSMITH_PROJECT_ID=12
   FLAGSMITH_WEBHOOK_SECRET=any-long-random-string
   SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...    # optional
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...  # optional
   FLAGGUARD_DASHBOARD_PASSWORD=...                          # optional basic auth (user: admin)
   FLAGGUARD_MODE=enforce                                    # or "monitor" to alert only
   ```
3. Run FlagGuard (`docker compose up -d flagguard`, or build the `Dockerfile`).
4. In each Flagsmith environment, go to Settings → Webhooks and add `https://<flagguard-host>/api/webhook` with
   the same secret.

Self-hosted Flagsmith blocks webhooks to private addresses. If FlagGuard runs on your internal network, allow
its host with `SSRF_ALLOWED_HOSTS` (see `docker-compose.yml`). Flagsmith's URL validator also needs a dotted
hostname, which is why the compose file gives FlagGuard the alias `flagguard.internal`.

Start in `monitor` mode to see what would be rolled back, then switch to `enforce`.

## In CI: `flagguard check`

```bash
pnpm flagguard check           # human-readable, exit 1 if any value is invalid
pnpm flagguard check --json    # {"checked":7,"failed":[]}, small output for CI logs and AI agents
```

As a GitHub Action, [on the Marketplace](https://github.com/marketplace/actions/flagguard-flagsmith-config-check) (the runner must be able to reach your Flagsmith API):

```yaml
- uses: mrstrange1708/flagguard@v1
  with:
    api-url: https://flagsmith.example.com/api/v1
    admin-key: ${{ secrets.FLAGSMITH_ADMIN_KEY }}
    project-id: 12
```

Flagsmith doesn't retry failed webhooks. Running `flagguard check` on a schedule catches anything FlagGuard
missed while it was down.

## For AI agents: the `flagsmith-safe-config` skill

[`skills/flagsmith-safe-config`](skills/flagsmith-safe-config/SKILL.md) is an [Agent Skill](https://agentskills.io)
built on the [Flagsmith CLI](https://docs.flagsmith.com/integrating-with-flagsmith/CLI). It takes a coding agent
through a whole remote config change:

1. Read only the values it needs (`flagsmith flag get … --jq '.value'`)
2. Build the new value with `jq`, changing only the requested keys
3. Check it against the rule ([`scripts/check-value.sh`](skills/flagsmith-safe-config/scripts/check-value.sh)), or
   against the current value's shape when there is no rule
4. Show an old→new diff and **wait for a human "yes" before any production write**
5. Apply with `flagsmith flag update … --yes`, read it back, and leave a one-line rollback command

It also has a repair mode driven by `flagguard check --json`. Even if an agent skips the skill, FlagGuard still
rolls back what it writes.

**Install** into any project, for Claude Code, Cursor, Codex and other agents:

```bash
npx skills add mrstrange1708/flagguard --skill flagsmith-safe-config
```

Inside this repo, Claude Code picks it up automatically (`.claude/skills/` links to it).

**Tested** with Claude Code (`claude-sonnet-5-5`) against self-hosted Flagsmith:

| Prompt | Result |
|---|---|
| "Set max_items in checkout_config to 20 in the Development environment." | Checked against the rule, applied, read back, gave a rollback command. 7 turns, 1,350 output tokens |
| "Set max_items in checkout_config to 25 in Production, including the premium segment." | Checked both targets, showed both diffs and rollback commands, and **stopped for approval: nothing written**. It also pointed out the change would *lower* the premium limit (50 → 25). **Demo run (in the video): 6 turns, 1,303 output tokens** |

## How we used Flagsmith

| Part | How |
|---|---|
| **Self-hosted Flagsmith** | Official Docker Compose setup, seeded by `scripts/seed.mjs` through the API |
| **Remote config** | The values FlagGuard validates: JSON `checkout_config`, string `promo_code` |
| **Feature flags** | The demo shop's `new_checkout` release toggle and every value it reads |
| **Segments** | A `premium` segment override with its own `checkout_config`, validated and rolled back like defaults |
| **Experimentation (A/B)** | `promo_code` is multivariate. `flagguard check` validates every variant, so a broken variant can't go live |
| **Flagsmith API** | Environment webhooks (`FLAG_UPDATED`, HMAC-verified), Admin API for reading and rolling back values |
| **Flagsmith CLI** | The Agent Skill uses `flag get`, `flag list`, `flag update --segment`, `environment list`, `--jq` |
| **JS SDK** | The demo shop reads flags with `flagsmith` from npm and polls every 3s |

## Design notes

- **Rollback target.** For environment defaults, Flagsmith's webhook includes `previous_state`. For segment
  overrides it doesn't, so FlagGuard keeps the last valid value of every target in `data/last-good.json`, filled from
  approved changes and from each dashboard scan.
- **Never makes things worse.** It only rolls back to a value that passes the rule itself. It does nothing if the
  rejected value is no longer live (a late or replayed webhook never overwrites a newer edit). It ignores the echo
  of its own rollback.
- **Security.** Webhooks are HMAC-SHA256 verified with a timing-safe compare, payloads are parsed with zod, the
  dashboard can sit behind basic auth, ports bind to localhost, and Flagsmith values are HTML-escaped in the demo.
- **Small on purpose.** One Next.js app (dashboard + webhook), one package (`packages/flagguard`: rules, Flagsmith
  client, rollback, CLI), an append-only JSONL event log. No extra database.

## Limitations

- Identity overrides are alerted, not rolled back yet.
- The Flagsmith API client reads the first 100 items of each list.
- Tested against self-hosted Flagsmith with v1 feature versioning. Environments using feature versioning v2 or
  change requests haven't been tested.

## Development

```bash
docker compose up -d flagsmith
FLAGGUARD_WEBHOOK_URL=http://host.docker.internal:3000/api/webhook pnpm seed
pnpm dev          # dashboard with hot reload on :3000
pnpm test         # vitest: rollback, segment overrides, stale webhooks, signatures
```

```
apps/web/                  Next.js 16: dashboard (app/page.tsx), webhook (app/api/webhook), demo shop (app/demo)
apps/site/                 Website + browser playground (Aceternity UI), deployed on Vercel
packages/flagguard/src/    rules.ts · guard.ts · flagsmith.ts · scan.ts · alerts.ts · events.ts · cli.ts
skills/                    flagsmith-safe-config Agent Skill
scripts/seed.mjs           seeds a fresh Flagsmith for the demo
action.yml                 GitHub Action for `flagguard check`
```

Built for the [WeMakeDevs × Flagsmith hackathon](https://www.wemakedevs.org/hackathons/flagsmith).

## License

MIT

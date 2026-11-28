#!/usr/bin/env node
// flagguard check [--json]   Validate every live guarded value; exit 1 if any breaks its rule.
import { parseArgs } from 'node:util'
import { flagsmithClient } from './flagsmith.ts'
import { loadRules } from './load-rules.ts'
import { scan } from './scan.ts'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean', default: false },
    rules: { type: 'string', default: process.env.FLAGGUARD_RULES ?? 'flagguard.rules.json' },
    project: { type: 'string', default: process.env.FLAGSMITH_PROJECT_ID },
  },
})

if (positionals[0] !== 'check' || !/^\d+$/.test(values.project ?? '')) {
  console.error('usage: flagguard check [--json] [--rules flagguard.rules.json] [--project <id>]')
  console.error('env:   FLAGSMITH_API_URL, FLAGSMITH_ADMIN_KEY, FLAGSMITH_PROJECT_ID')
  process.exit(2)
}

const results = await scan(loadRules(values.rules), flagsmithClient(), Number(values.project))
const failed = results.filter((r) => !r.ok)

if (values.json) {
  // Only failures plus a count: keeps output small for CI logs and AI agents.
  console.log(JSON.stringify({ checked: results.length, failed }))
} else {
  for (const r of results) {
    console.log(`${r.ok ? '✅' : '❌'} ${r.feature}  [${r.environment} · ${r.target}]${r.ok ? '' : '\n   ' + r.errors.join('\n   ')}`)
  }
  console.log(`\n${results.length} values checked, ${failed.length} invalid`)
}
process.exit(failed.length ? 1 : 0)

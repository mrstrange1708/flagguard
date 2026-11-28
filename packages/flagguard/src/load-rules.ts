import { readFileSync } from 'node:fs'
import { compileRules, type Rules } from './rules.ts'

/** Rules file: `{ "<feature name>": <JSON Schema>, ... }`. Kept apart from rules.ts so that stays browser-safe. */
export function loadRules(path = process.env.FLAGGUARD_RULES ?? 'flagguard.rules.json'): Rules {
  return compileRules(JSON.parse(readFileSync(path, 'utf8')))
}

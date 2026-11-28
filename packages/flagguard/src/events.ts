import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FlagValue } from './rules.ts'

export type GuardEvent = {
  at: string
  feature: string
  environment: string
  target: string // "default", "segment: premium" or "identity: alice"
  changedBy: string
  value: FlagValue
  previous: FlagValue | undefined
  ok: boolean
  errors: string[]
  action: 'allowed' | 'reverted' | 'alerted' // alerted = invalid but nothing valid to roll back to
}

// Append-only log, one JSON object per line. Survives restarts via the data volume.
const dir = () => process.env.FLAGGUARD_DATA_DIR ?? 'data'
const file = () => join(dir(), 'events.jsonl')
const goodFile = () => join(dir(), 'last-good.json')

export function recordEvent(event: GuardEvent) {
  mkdirSync(dir(), { recursive: true })
  appendFileSync(file(), JSON.stringify(event) + '\n')
}

// Last valid value per "feature|environment|target". Flagsmith's webhook has no previous_state for
// segment overrides, so this is what those get rolled back to.
export const goodKey = (feature: string, environment: string, target: string) => `${feature}|${environment}|${target}`

export function lastGood(key: string): FlagValue | undefined {
  return readGood()[key]
}

export function rememberGood(entries: [key: string, value: FlagValue][]) {
  const good = readGood()
  if (entries.every(([k, v]) => good[k] === v)) return
  for (const [k, v] of entries) good[k] = v
  mkdirSync(dir(), { recursive: true })
  writeFileSync(goodFile(), JSON.stringify(good, null, 2))
}

function readGood(): Record<string, FlagValue> {
  try {
    return JSON.parse(readFileSync(goodFile(), 'utf8'))
  } catch {
    return {}
  }
}

export function readEvents(limit = 50): GuardEvent[] {
  let text = ''
  try {
    text = readFileSync(file(), 'utf8')
  } catch {
    return []
  }
  // ponytail: reads the whole file; fine for thousands of events, tail-read if it grows past that.
  return text.trim().split('\n').filter(Boolean).slice(-limit).reverse().map((l) => JSON.parse(l))
}

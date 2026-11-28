import { readFileSync } from 'node:fs'
import { Ajv, type ValidateFunction } from 'ajv'

export type FlagValue = string | number | boolean | null
export type Verdict = { ok: true } | { ok: false; errors: string[] }
export type Rules = {
  features: string[]
  schema(feature: string): object | undefined
  check(feature: string, value: FlagValue): Verdict | null // null = feature has no rule
}

/** Rules file: `{ "<feature name>": <JSON Schema>, ... }`. */
export function loadRules(path = process.env.FLAGGUARD_RULES ?? 'flagguard.rules.json'): Rules {
  return compileRules(JSON.parse(readFileSync(path, 'utf8')))
}

export function compileRules(schemas: Record<string, object>): Rules {
  const ajv = new Ajv({ allErrors: true })
  const validators = new Map<string, ValidateFunction>()
  for (const [feature, schema] of Object.entries(schemas)) {
    if (feature.startsWith('$')) continue // allow "$schema"/"$comment" keys at the top level
    validators.set(feature, ajv.compile(schema))
  }

  return {
    features: [...validators.keys()],
    schema: (feature) => validators.get(feature)?.schema as object | undefined,
    check(feature, value) {
      const validate = validators.get(feature)
      if (!validate) return null
      const parsed = parseValue(value, validate.schema as { type?: string | string[] })
      if (!parsed.ok) return parsed
      if (validate(parsed.value)) return { ok: true }
      return {
        ok: false,
        errors: (validate.errors ?? []).map((e) => `${e.instancePath || 'value'} ${e.message}`),
      }
    },
  }
}

// Flagsmith stores remote config as a string, int or bool. A rule whose type is "string"
// validates the raw text; any other rule expects the text to be JSON (objects, arrays, numbers).
function parseValue(
  value: FlagValue,
  schema: { type?: string | string[] },
): { ok: true; value: unknown } | { ok: false; errors: string[] } {
  if (typeof value !== 'string') return { ok: true, value }
  const types = [schema.type ?? []].flat()
  if (types.length === 0 || types.includes('string')) return { ok: true, value }
  try {
    return { ok: true, value: JSON.parse(value) }
  } catch (e) {
    return { ok: false, errors: [`value is not valid JSON (${(e as Error).message})`] }
  }
}

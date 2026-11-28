import type { Flagsmith } from './flagsmith.ts'
import type { FlagValue, Rules } from './rules.ts'

export type ScanResult = {
  feature: string
  environment: string // "all" for A/B variant values, which are shared by every environment
  target: string // "default", "segment: <name>" or "variant #<id>"
  value: FlagValue
  ok: boolean
  errors: string[]
}

/** Checks every guarded value that is live right now: defaults, segment overrides and A/B variants. */
export async function scan(rules: Rules, flagsmith: Flagsmith, projectId: number): Promise<ScanResult[]> {
  const [environments, features] = await Promise.all([flagsmith.environments(projectId), flagsmith.features(projectId)])
  const guarded = features.filter((f) => rules.features.includes(f.name))
  const results: ScanResult[] = []
  const add = (feature: string, environment: string, target: string, value: FlagValue) => {
    const verdict = rules.check(feature, value)!
    results.push({ feature, environment, target, value, ok: verdict.ok, errors: verdict.ok ? [] : verdict.errors })
  }

  for (const f of guarded) {
    for (const o of f.multivariate_options) add(f.name, 'all', `variant #${o.id}`, o.value)
    await Promise.all(
      environments.map(async (env) => {
        const [states, segments] = await Promise.all([
          flagsmith.featureStates(env.id, f.id),
          flagsmith.featureSegments(env.id, f.id),
        ])
        for (const s of states) {
          const segment = segments.find((fs) => fs.id === s.feature_segment)
          add(f.name, env.name, segment ? `segment: ${segment.segment_name}` : 'default', s.value)
        }
      }),
    )
  }
  return results
}

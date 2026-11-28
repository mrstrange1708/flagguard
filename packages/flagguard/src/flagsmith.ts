import type { FlagValue } from './rules.ts'

// Thin client for the Flagsmith Admin API, using an organisation (master) API key.
export type Flagsmith = ReturnType<typeof flagsmithClient>

type TypedValue = { type: string; string_value: string | null; integer_value: number | null; boolean_value: boolean | null }
export type FeatureState = { id: number; feature: number; environment: number; feature_segment: number | null; value: FlagValue }
export type Feature = { id: number; name: string; multivariate_options: { id: number; value: FlagValue }[] }

export function flagsmithClient(
  apiUrl = process.env.FLAGSMITH_API_URL ?? 'http://localhost:8000/api/v1',
  adminKey = process.env.FLAGSMITH_ADMIN_KEY,
) {
  if (!adminKey) throw new Error('FLAGSMITH_ADMIN_KEY is not set')

  async function call<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
    const res = await fetch(`${apiUrl}${path}`, {
      method: init?.method ?? 'GET',
      headers: { authorization: `Api-Key ${adminKey}`, 'content-type': 'application/json' },
      body: init && JSON.stringify(init.body),
    })
    if (!res.ok) throw new Error(`Flagsmith ${init?.method ?? 'GET'} ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return res.json() as Promise<T>
  }

  // ponytail: reads only the first page (100 items); follow `next` if a project outgrows that.
  const list = async <T>(path: string) =>
    (await call<{ results: T[] }>(`${path}${path.includes('?') ? '&' : '?'}page_size=100`)).results

  return {
    environments: (projectId: number) =>
      list<{ id: number; name: string; api_key: string }>(`/environments/?project=${projectId}`),

    features: async (projectId: number): Promise<Feature[]> =>
      (await list<{ id: number; name: string; multivariate_options: (Omit<TypedValue, 'type'> & { id: number; type: string })[] }>(
        `/projects/${projectId}/features/`,
      )).map((f) => ({ id: f.id, name: f.name, multivariate_options: f.multivariate_options.map((o) => ({ id: o.id, value: fromTyped(o) })) })),

    /** Environment default + every segment override of a feature in one environment. */
    featureStates: async (environmentId: number, featureId: number): Promise<FeatureState[]> =>
      (await list<Omit<FeatureState, 'value'> & { feature_state_value: TypedValue }>(
        `/features/featurestates/?environment=${environmentId}&feature=${featureId}`,
      )).map(({ feature_state_value, ...s }) => ({ ...s, value: fromTyped(feature_state_value) })),

    /** Links a segment to the feature-segment id its override is stored under. */
    featureSegments: (environmentId: number, featureId: number) =>
      list<{ id: number; segment: number; segment_name: string }>(
        `/features/feature-segments/?environment=${environmentId}&feature=${featureId}`,
      ),

    setValue: (state: Pick<FeatureState, 'id' | 'environment' | 'feature'>, value: FlagValue) =>
      call(`/features/featurestates/${state.id}/`, {
        method: 'PATCH',
        // The API needs environment + feature even on PATCH, or it 500s.
        body: { environment: state.environment, feature: state.feature, feature_state_value: toTyped(value) },
      }),
  }
}

function fromTyped(v: Omit<TypedValue, 'type'> & { type: string }): FlagValue {
  if (v.type === 'int') return v.integer_value
  if (v.type === 'bool') return v.boolean_value
  return v.string_value
}

function toTyped(value: FlagValue): TypedValue {
  const empty = { string_value: null, integer_value: null, boolean_value: null }
  if (typeof value === 'number') return { ...empty, type: 'int', integer_value: value }
  if (typeof value === 'boolean') return { ...empty, type: 'bool', boolean_value: value }
  return { ...empty, type: 'unicode', string_value: value }
}

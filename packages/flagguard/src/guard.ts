import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { sendAlerts } from './alerts.ts'
import { goodKey, lastGood, recordEvent, rememberGood, type GuardEvent } from './events.ts'
import type { Flagsmith } from './flagsmith.ts'
import type { Rules } from './rules.ts'

// Shape of Flagsmith's environment webhook (event_type FLAG_UPDATED). Unknown keys are stripped.
const state = z.object({
  environment: z.object({ id: z.number(), name: z.string() }),
  feature: z.object({ id: z.number(), name: z.string() }),
  feature_segment: z.object({ segment: z.object({ id: z.number(), name: z.string() }) }).nullable(),
  feature_state_value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  identity: z.number().nullable(),
  identity_identifier: z.string().nullable(),
})
export const webhookPayload = z.object({
  event_type: z.string(),
  data: z.object({
    changed_by: z.string().nullish(),
    new_state: state.nullish(), // null when a flag is deleted
    previous_state: state.nullish(), // missing when an override is created
  }),
})
export type WebhookPayload = z.infer<typeof webhookPayload>

/** Flagsmith signs the raw body with HMAC-SHA256 (hex) in the X-Flagsmith-Signature header. */
export function verifySignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  const given = Buffer.from(signature, 'hex')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

type Deps = {
  rules: Rules
  flagsmith: Flagsmith
  alert?: typeof sendAlerts
  record?: typeof recordEvent
  memory?: { get: typeof lastGood; set: typeof rememberGood }
  /** "monitor" only alerts; use it to try FlagGuard on a live project before letting it roll back. */
  mode?: 'enforce' | 'monitor'
}

/** Validates one flag change; rolls back to the last valid value if the new one breaks its rule. */
export async function handleChange(
  { data }: WebhookPayload,
  {
    rules,
    flagsmith,
    alert = sendAlerts,
    record = recordEvent,
    memory = { get: lastGood, set: rememberGood },
    mode = process.env.FLAGGUARD_MODE === 'monitor' ? 'monitor' : 'enforce',
  }: Deps,
): Promise<GuardEvent | null> {
  const next = data.new_state
  if (!next) return null
  const verdict = rules.check(next.feature.name, next.feature_state_value)
  if (!verdict) return null // no rule for this feature

  const target = next.identity_identifier
    ? `identity: ${next.identity_identifier}`
    : next.feature_segment
      ? `segment: ${next.feature_segment.segment.name}`
      : 'default'
  const key = goodKey(next.feature.name, next.environment.name, target)
  const previous = data.previous_state ? data.previous_state.feature_state_value : memory.get(key)
  const event: GuardEvent = {
    at: new Date().toISOString(),
    feature: next.feature.name,
    environment: next.environment.name,
    target,
    changedBy: data.changed_by ?? 'unknown',
    value: next.feature_state_value,
    previous,
    ok: verdict.ok,
    errors: verdict.ok ? [] : verdict.errors,
    action: 'allowed',
  }

  if (verdict.ok) {
    // Already the known-good value: this is the echo of our own rollback (or a no-op save).
    if (memory.get(key) === next.feature_state_value) return null
    memory.set([[key, next.feature_state_value]])
  } else {
    // Only roll back to a value that itself passes the rule, so we never swap one bad value for another.
    const canRevert = mode === 'enforce' && previous !== undefined && rules.check(next.feature.name, previous)?.ok
    // ponytail: identity overrides are alerted, not reverted; add the identities endpoint if teams need it.
    const outcome = canRevert && !next.identity ? await revert(flagsmith, next, previous) : 'alerted'
    if (outcome === 'stale') return null // a late or replayed webhook: the live value has already moved on
    event.action = outcome
    await alert(event)
  }
  record(event)
  return event
}

async function revert(
  flagsmith: Flagsmith,
  next: z.infer<typeof state>,
  previous: GuardEvent['previous'],
): Promise<'reverted' | 'alerted' | 'stale'> {
  const [states, segments] = await Promise.all([
    flagsmith.featureStates(next.environment.id, next.feature.id),
    next.feature_segment ? flagsmith.featureSegments(next.environment.id, next.feature.id) : null,
  ])
  const featureSegment = next.feature_segment
    ? segments?.find((fs) => fs.segment === next.feature_segment?.segment.id)?.id
    : null
  const target = states.find((s) => s.feature_segment === (featureSegment ?? null))
  if (!target || featureSegment === undefined) return 'alerted'
  // Never overwrite a newer edit: only roll back if the rejected value is still the live one.
  if (target.value !== next.feature_state_value) return 'stale'
  await flagsmith.setValue(target, previous ?? null)
  return 'reverted'
}

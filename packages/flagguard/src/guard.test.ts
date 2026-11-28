import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { Flagsmith } from './flagsmith.ts'
import { handleChange, verifySignature, type WebhookPayload } from './guard.ts'
import { compileRules } from './rules.ts'

const rules = compileRules({
  checkout_config: { type: 'object', properties: { max_items: { type: 'integer' } }, required: ['max_items'] },
})

const state = (value: string, segment: { id: number; name: string } | null = null) => ({
  environment: { id: 2, name: 'Production' },
  feature: { id: 1, name: 'checkout_config' },
  feature_segment: segment && { segment },
  feature_state_value: value,
  identity: null,
  identity_identifier: null,
})
const payload = (next: string, prev?: string, segment?: { id: number; name: string }): WebhookPayload => ({
  event_type: 'FLAG_UPDATED',
  data: { changed_by: 'pm@acme.com', new_state: state(next, segment), previous_state: prev === undefined ? undefined : state(prev, segment) },
})

// `live` is what Flagsmith currently holds for both the default and the premium override.
function fakeFlagsmith(live: string) {
  return {
    featureStates: vi.fn(async () => [
      { id: 10, feature: 1, environment: 2, feature_segment: null, value: live },
      { id: 11, feature: 1, environment: 2, feature_segment: 5, value: live },
    ]),
    featureSegments: vi.fn(async () => [{ id: 5, segment: 9, segment_name: 'premium' }]),
    setValue: vi.fn(async () => ({})),
  } as unknown as Flagsmith & { setValue: ReturnType<typeof vi.fn> }
}
const deps = (flagsmith = fakeFlagsmith(''), remembered?: string) => ({
  rules,
  flagsmith,
  alert: vi.fn(async () => {}),
  record: vi.fn(),
  memory: { get: vi.fn(() => remembered), set: vi.fn() },
})

describe('handleChange', () => {
  it('allows a valid value without touching Flagsmith', async () => {
    const d = deps()
    const event = await handleChange(payload('{"max_items":5}', '{"max_items":3}'), d)
    expect(event?.action).toBe('allowed')
    expect(d.flagsmith.setValue).not.toHaveBeenCalled()
    expect(d.alert).not.toHaveBeenCalled()
  })

  it('rolls an invalid default value back to the previous one and alerts', async () => {
    const d = deps(fakeFlagsmith('{"max_items":"ten"}'))
    const event = await handleChange(payload('{"max_items":"ten"}', '{"max_items":3}'), d)
    expect(event?.action).toBe('reverted')
    expect(event?.errors).toEqual(['/max_items must be integer'])
    expect(d.flagsmith.setValue).toHaveBeenCalledWith(expect.objectContaining({ id: 10 }), '{"max_items":3}')
    expect(d.alert).toHaveBeenCalledOnce()
  })

  it('rolls back the right segment override', async () => {
    const d = deps(fakeFlagsmith('not json'))
    await handleChange(payload('not json', '{"max_items":3}', { id: 9, name: 'premium' }), d)
    expect(d.flagsmith.setValue).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }), '{"max_items":3}')
  })

  it('falls back to the remembered last-good value when Flagsmith sends no previous_state', async () => {
    const d = deps(fakeFlagsmith('not json'), '{"max_items":7}')
    const event = await handleChange(payload('not json', undefined, { id: 9, name: 'premium' }), d)
    expect(event?.action).toBe('reverted')
    expect(d.memory.get).toHaveBeenCalledWith('checkout_config|Production|segment: premium')
    expect(d.flagsmith.setValue).toHaveBeenCalledWith(expect.objectContaining({ id: 11 }), '{"max_items":7}')
  })

  it('does nothing for a late or replayed webhook whose value is no longer live', async () => {
    const d = deps(fakeFlagsmith('{"max_items":4}'))
    expect(await handleChange(payload('{"max_items":"ten"}', '{"max_items":3}'), d)).toBeNull()
    expect(d.flagsmith.setValue).not.toHaveBeenCalled()
    expect(d.alert).not.toHaveBeenCalled()
  })

  it('ignores the echo of its own rollback', async () => {
    const d = deps(fakeFlagsmith(''), '{"max_items":3}')
    expect(await handleChange(payload('{"max_items":3}', '{"max_items":"ten"}'), d)).toBeNull()
    expect(d.record).not.toHaveBeenCalled()
  })

  it('only alerts in monitor mode', async () => {
    const d = { ...deps(fakeFlagsmith('{"max_items":"ten"}')), mode: 'monitor' as const }
    const event = await handleChange(payload('{"max_items":"ten"}', '{"max_items":3}'), d)
    expect(event?.action).toBe('alerted')
    expect(d.flagsmith.setValue).not.toHaveBeenCalled()
  })

  it('remembers valid values', async () => {
    const d = deps()
    await handleChange(payload('{"max_items":5}'), d)
    expect(d.memory.set).toHaveBeenCalledWith([['checkout_config|Production|default', '{"max_items":5}']])
  })

  it('only alerts when the previous value is invalid too, or there is none', async () => {
    for (const prev of ['{"max_items":"x"}', undefined]) {
      const d = deps()
      const event = await handleChange(payload('{}', prev), d)
      expect(event?.action).toBe('alerted')
      expect(d.flagsmith.setValue).not.toHaveBeenCalled()
    }
  })

  it('ignores features without a rule', async () => {
    const p = payload('anything')
    p.data.new_state!.feature.name = 'unguarded'
    expect(await handleChange(p, deps())).toBeNull()
  })
})

describe('verifySignature', () => {
  it('accepts Flagsmith HMAC-SHA256 signatures and rejects anything else', () => {
    const body = '{"event_type":"FLAG_UPDATED"}'
    const sig = createHmac('sha256', 's3cret').update(body).digest('hex')
    expect(verifySignature(body, sig, 's3cret')).toBe(true)
    expect(verifySignature(body, sig, 'wrong')).toBe(false)
    expect(verifySignature(body, 'zz', 's3cret')).toBe(false)
    expect(verifySignature(body, null, 's3cret')).toBe(false)
  })
})

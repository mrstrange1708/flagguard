import type { GuardEvent } from './events.ts'

/** Posts a blocked change to Slack and/or Discord incoming webhooks, whichever are configured. */
export async function sendAlerts(
  e: GuardEvent,
  urls = { slack: process.env.SLACK_WEBHOOK_URL, discord: process.env.DISCORD_WEBHOOK_URL },
) {
  const headline =
    e.action === 'reverted'
      ? `🛡️ FlagGuard rolled back \`${e.feature}\` in ${e.environment}`
      : `🚨 Invalid value is live: \`${e.feature}\` in ${e.environment} (nothing valid to roll back to)`
  const fields: [string, string][] = [
    ['Changed by', `${e.changedBy} (${e.target})`],
    ['Rejected value', code(e.value)],
    ['Why', e.errors.join('; ')],
    e.action === 'reverted' ? ['Restored', code(e.previous)] : ['Action needed', 'fix the value in Flagsmith'],
  ]
  // Slack bolds with *x*, Discord with **x**.
  const message = (b: string) => [headline, ...fields.map(([k, v]) => `${b}${k}:${b} ${v}`)].join('\n')

  const posts = []
  if (urls.slack) posts.push(post(urls.slack, { text: message('*') }))
  if (urls.discord) posts.push(post(urls.discord, { content: message('**') }))
  for (const r of await Promise.allSettled(posts)) {
    if (r.status === 'rejected') console.error('[flagguard] alert failed:', r.reason)
  }
}

const code = (v: unknown) => '`' + String(v).replaceAll('`', "'").slice(0, 300) + '`'

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
}

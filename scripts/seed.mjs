// Seeds a fresh self-hosted Flagsmith with the demo project, flags and the FlagGuard webhook,
// then writes the keys FlagGuard needs to .env. Run once after `docker compose up -d`.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const API = process.env.FLAGSMITH_API_URL ?? 'http://localhost:8000/api/v1'
// Inside compose Flagsmith reaches FlagGuard by service name. For `pnpm dev` on the host use
// FLAGGUARD_WEBHOOK_URL=http://host.docker.internal:3000/api/webhook
const WEBHOOK_URL = process.env.FLAGGUARD_WEBHOOK_URL ?? 'http://flagguard.internal:3000/api/webhook'
const EMAIL = process.env.ADMIN_EMAIL ?? 'admin@flagguard.dev'
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'Tq7!mangoRiver42'

async function call(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: token }) },
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`)
  return data
}

if (existsSync('.env') && /FLAGSMITH_ADMIN_KEY=\S/.test(readFileSync('.env', 'utf8'))) {
  console.log('Already seeded (.env has FLAGSMITH_ADMIN_KEY). Reset with: docker compose down -v && rm .env')
  process.exit(0)
}

// Flagsmith takes a while to migrate and boot on first start.
for (let i = 0; ; i++) {
  const up = await fetch(API.replace(/\/api\/v1$/, '/health/liveness/')).then((r) => r.ok, () => false)
  if (up) break
  if (i === 60) throw new Error(`Flagsmith is not answering at ${API}`)
  if (i === 0) console.log('Waiting for Flagsmith…')
  await new Promise((r) => setTimeout(r, 3000))
}

await call('/auth/users/', {
  body: { email: EMAIL, password: PASSWORD, re_password: PASSWORD, first_name: 'Admin', last_name: 'User', sign_up_type: 'NO_INVITE' },
}).catch((e) => console.log('signup skipped:', e.message))
const { key } = await call('/auth/login/', { body: { email: EMAIL, password: PASSWORD } })
const user = `Token ${key}`

const org = await call('/organisations/', { token: user, body: { name: 'Acme Shop' } })
const project = await call('/projects/', { token: user, body: { name: 'Storefront', organisation: org.id } })
const envs = {}
for (const name of ['Development', 'Production']) {
  envs[name] = await call('/environments/', { token: user, body: { name, project: project.id } })
}

const features = [
  {
    name: 'checkout_config',
    initial_value: JSON.stringify({ currency: 'INR', max_items: 10, free_shipping_over: 999 }),
    description: 'Checkout settings read by the storefront. Guarded by flagguard.rules.json.',
  },
  { name: 'promo_code', initial_value: 'DIWALI', description: 'Banner promo code: 6 uppercase letters or digits.' },
  { name: 'new_checkout', initial_value: '', description: 'Release toggle for the redesigned checkout.' },
]
const created = {}
for (const f of features) {
  created[f.name] = await call(`/projects/${project.id}/features/`, { token: user, body: { ...f, type: 'STANDARD', default_enabled: true } })
}

// Premium customers get a bigger basket: a segment override FlagGuard also guards.
const premium = await call(`/projects/${project.id}/segments/`, {
  token: user,
  body: {
    name: 'premium',
    project: project.id,
    rules: [{ type: 'ALL', conditions: [], rules: [{ type: 'ANY', rules: [], conditions: [{ property: 'plan', operator: 'EQUAL', value: 'premium' }] }] }],
  },
})
const featureSegment = await call('/features/feature-segments/', {
  token: user,
  body: { feature: created.checkout_config.id, segment: premium.id, environment: envs.Production.id },
})
await call('/features/featurestates/', {
  token: user,
  body: {
    feature: created.checkout_config.id,
    environment: envs.Production.id,
    feature_segment: featureSegment.id,
    enabled: true,
    feature_state_value: { type: 'unicode', string_value: JSON.stringify({ currency: 'INR', max_items: 50, free_shipping_over: 0 }) },
  },
})

// An A/B test on the promo code: variant values are checked by `flagguard check` too.
for (const code of ['FESTIVE20', 'FLASH15']) {
  await call(`/projects/${project.id}/features/${created.promo_code.id}/mv-options/`, {
    token: user,
    body: { feature: created.promo_code.id, type: 'unicode', string_value: code, default_percentage_allocation: 33 },
  })
}

const secret = randomBytes(24).toString('hex')
for (const env of Object.values(envs)) {
  await call(`/environments/${env.api_key}/webhooks/`, { token: user, body: { url: WEBHOOK_URL, enabled: true, secret } })
}

const adminKey = await call(`/organisations/${org.id}/master-api-keys/`, {
  token: user,
  body: { name: 'flagguard', is_admin: true },
})

writeFileSync(
  '.env',
  [
    `FLAGSMITH_API_URL=${API}`,
    `FLAGSMITH_ADMIN_KEY=${adminKey.key}`,
    `FLAGSMITH_WEBHOOK_SECRET=${secret}`,
    `FLAGSMITH_PROJECT_ID=${project.id}`,
    `DEMO_ENVIRONMENT_KEY=${envs.Production.api_key}`,
    `SLACK_WEBHOOK_URL=`,
    `DISCORD_WEBHOOK_URL=`,
    '',
  ].join('\n'),
)
console.log(`Seeded. Dashboard: http://localhost:8000 (${EMAIL} / ${PASSWORD}). Keys written to .env`)

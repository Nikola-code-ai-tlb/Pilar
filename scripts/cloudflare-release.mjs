import { readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'

const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, GITHUB_SHA, VITE_PILAR_ORIGIN } = process.env
if (!/^[a-f0-9]{40}$/.test(GITHUB_SHA ?? '')) throw new Error('Missing Git revision')

async function preflight() {
  if (!/^[a-f0-9]{32}$/.test(CLOUDFLARE_ACCOUNT_ID ?? '') || !CLOUDFLARE_API_TOKEN)
    throw new Error('Missing deploy credentials')
  const base = 'https://api.cloudflare.com/client/v4/accounts/' + CLOUDFLARE_ACCOUNT_ID
  const response = await fetch(base + '/workers/scripts/pilar/settings', {
    headers: { Authorization: 'Bearer ' + CLOUDFLARE_API_TOKEN },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error('Cannot check Pilar Worker settings')
  const { result } = await response.json()
  const names = new Set(result.bindings.filter((b) => b.type === 'secret_text').map((b) => b.name))
  for (const name of [
    'DATABASE_URL',
    'NEON_AUTH_URL',
    'SPEECH_URL',
    'SPEECH_SECRET',
    'ELEVENLABS_API_KEY',
    'BILLING_CHECKOUT',
    'BILLING_ORIGIN',
    'BILLING_MANAGED_APPROVED',
    'BILLING_SERBIA',
    'STRIPE_PRICE_ID',
    'STRIPE_PORTAL_CONFIGURATION_ID',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
  ]) {
    if (!names.has(name)) throw new Error('Missing Worker secret ' + name)
  }
}

async function verify() {
  const pages = await Promise.all(
    ['index', 'privacy'].map((name) => readFile('dist/client/' + name + '.html')),
  )
  const get = (path) =>
    fetch(new URL(path + '?revision=' + GITHUB_SHA, VITE_PILAR_ORIGIN), {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await wait(5000)
    try {
      const api = await get('/api/health')
      if (!api.ok || api.headers.get('X-Pilar-Revision') !== GITHUB_SHA || !(await api.json()).ok) continue
      const matches = await Promise.all(
        ['/', '/privacy'].map(async (path, i) => {
          const page = await get(path)
          return (
            page.ok &&
            page.headers.has('Content-Security-Policy') &&
            pages[i].equals(new Uint8Array(await page.arrayBuffer()))
          )
        }),
      )
      if (matches.every(Boolean)) {
        console.log('Live API, homepage and privacy page match ' + GITHUB_SHA)
        return
      }
    } catch {
      // Allow time for Cloudflare to start serving the new version.
    }
  }
  throw new Error('Could not confirm the published revision and site. Check the Cloudflare deployment.')
}

if (process.argv[2] === 'preflight') await preflight()
else if (process.argv[2] === 'verify') await verify()
else throw new Error('Choose preflight or verify')

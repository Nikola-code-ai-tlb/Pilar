import assert from 'node:assert/strict'
import { test } from 'node:test'
import { launchSettings } from '../src/launch.ts'
import { assetHeaders } from '../scripts/headers.mjs'
import worker from './index.ts'

test('production aliases redirect reader links and privacy pages to the exact HTTPS site', async () => {
  for (const origin of ['https://pilar.nikolamarkovic-idea.workers.dev', 'https://www.hellopilar.com']) {
    for (const [method, path] of [
      ['GET', '/?sample=es'],
      ['GET', '/?reader=1&billing=return&x=%2F%3F+x'],
      ['HEAD', '/privacy'],
    ]) {
      const response = await worker.fetch(new Request(origin + path, { method }), {})
      assert.equal(response.status, 308)
      assert.equal(response.headers.get('location'), 'https://hellopilar.com' + path)
    }
    assert.equal((await worker.fetch(new Request(origin + '/api/health'), {})).status, 200)
    assert.equal((await worker.fetch(new Request(origin + '/api/state'), {})).status, 401)
  }
})

test('canonical pages, previews and non-navigation requests pass through to the asset binding', async () => {
  for (const [method, url] of [
    ['GET', 'https://hellopilar.com/?reader=1'],
    ['HEAD', 'https://hellopilar.com/privacy'],
    ['GET', 'https://preview.example.org/'],
    ['POST', 'https://www.hellopilar.com/'],
  ]) {
    const request = new Request(url, { method })
    const page = new Response(null, { headers: { 'Content-Security-Policy': "default-src 'self'" } })
    const env = { ASSETS: { fetch: (input) => (input === request ? page : null) } }
    assert.equal(await worker.fetch(request, env), page)
  }
})

test('only the liveness probe is anonymous, and returns no configuration', async () => {
  const probe = await worker.fetch(new Request('https://pilar.example/api/health'), {})
  assert.equal(probe.status, 200)
  assert.equal(probe.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await probe.json(), { ok: true })
  for (const path of ['state', 'health/private', 'delivery']) {
    const response = await worker.fetch(new Request('https://pilar.example/api/' + path), {})
    assert.equal(response.status, 401)
  }
})

test('the health probe exposes only a valid release commit in its revision header', async () => {
  for (const revision of ['a'.repeat(40), undefined, 'bad-value']) {
    const response = await worker.fetch(new Request('https://pilar.example/api/health'), {
      PILAR_REVISION: revision,
    })
    assert.equal(response.headers.get('x-pilar-revision'), revision?.length === 40 ? revision : null)
    assert.deepEqual(await response.json(), { ok: true })
  }
})

test('connected clients require a public HTTPS Auth endpoint', () => {
  const auth = 'https://branch.neonauth.example/db/auth'
  assert.doesNotThrow(() => launchSettings({ VITE_NEON_AUTH_URL: auth }))
  for (const url of ['http://auth.example', 'https://u:p@auth.example', auth + '?q=1', auth + '#token'])
    assert.throws(() => launchSettings({ VITE_NEON_AUTH_URL: url }), /VITE_NEON_AUTH_URL/)
})

test('account billing and Google require connected Auth and reject mixed checkout modes', () => {
  const auth = { VITE_NEON_AUTH_URL: 'https://branch.neonauth.example/db/auth' }
  assert.equal(launchSettings(auth).billing, false)
  assert.equal(launchSettings(auth).google, false)
  assert.throws(() => launchSettings({ VITE_BILLING: 'true' }))
  assert.throws(() => launchSettings({ VITE_GOOGLE_AUTH: 'true' }))
  const connected = { ...auth, VITE_BILLING: 'true', VITE_GOOGLE_AUTH: 'true' }
  assert.equal(launchSettings(connected).billing, true)
  assert.equal(launchSettings(connected).google, true)
  assert.throws(() =>
    launchSettings({ ...connected, VITE_SUPPORT_PORTAL: 'https://billing.stripe.com/p/login/example' }),
  )
})

test('funding is opt-in, requires a portal for checkout, and preserves portal-only access', () => {
  const empty = launchSettings({})
  assert.equal(empty.sponsor, null)
  assert.equal(empty.checkout, '')
  const portal = { VITE_SUPPORT_PORTAL: 'https://billing.stripe.com/p/login/example' }
  assert.equal(launchSettings(portal).portal, portal.VITE_SUPPORT_PORTAL)
  const checkout = { VITE_SUPPORT_CHECKOUT: 'https://buy.stripe.com/example' }
  assert.throws(() => launchSettings(checkout))
  assert.throws(() => launchSettings({ ...checkout, ...portal }))
  const valid = { ...checkout, ...portal, VITE_SUPPORT_MONTHLY_PRICE: 'USD 3' }
  assert.equal(launchSettings(valid).price, 'USD 3')
  for (const bad of [
    'https://buy.stripe.com.example/a',
    'https://x@buy.stripe.com/a',
    'http://buy.stripe.com/a',
  ])
    assert.throws(() => launchSettings({ ...valid, VITE_SUPPORT_CHECKOUT: bad }))
  const sponsor = { VITE_SPONSOR_NAME: 'Example', VITE_SPONSOR_MESSAGE: 'Example text' }
  assert.throws(() => launchSettings(sponsor))
  assert.throws(() => launchSettings({ ...sponsor, VITE_SPONSOR_URL: 'javascript:void(0)' }))
  assert.equal(
    launchSettings({ ...sponsor, VITE_SPONSOR_URL: 'https://example.org' }).sponsor.name,
    'Example',
  )
})

test('sponsored readings require a complete sponsor and aligned plain text for supported languages', () => {
  const fields = {
    VITE_SPONSOR_NAME: 'Example Press',
    VITE_SPONSOR_MESSAGE: 'Practice alongside our short stories.',
    VITE_SPONSOR_URL: 'https://example.test',
  }
  const article = {
    title: 'El parque',
    level: 'A2',
    paragraphs: ['Doy un paseo.'],
    translations: { en: ['I take a walk.'] },
  }
  const valid = JSON.stringify({ es: article })
  const configure = (VITE_SPONSOR_ARTICLES) => launchSettings({ ...fields, VITE_SPONSOR_ARTICLES })
  assert.deepEqual(configure(valid).sponsor.articles.es, article)
  assert.equal(configure('').sponsor.articles.es, undefined)
  assert.throws(() => launchSettings({ VITE_SPONSOR_ARTICLES: valid }))
  for (const invalid of [
    'invalid',
    '{}',
    'null',
    JSON.stringify({ xx: article }),
    JSON.stringify({ constructor: article }),
    ...[
      { title: '' },
      { level: 'A3' },
      { paragraphs: [] },
      { paragraphs: ['<img src="test">'] },
      { translations: { xx: ['Not supported'] } },
      { translations: { en: ['One', 'Two'] } },
      { translations: { es: ['Original'] } },
      { translations: { en: [' '] } },
      { script: 'track' },
    ].map((override) => JSON.stringify({ es: { ...article, ...override } })),
  ])
    assert.throws(() => configure(invalid), /VITE_SPONSOR_ARTICLES/)
})

test('asset policy trusts the build bootstrap and selected Auth origin', () => {
  const html = '<script>first()</script><script src="/bundle.js"></script><script>second()</script>'
  const headers = assetHeaders(html, 'https://auth.example.test/db/auth')
  assert.match(headers, /connect-src 'self' https:\/\/auth.example.test\n/)
  assert.equal(headers.match(/sha256-/g).length, 2)
  assert.doesNotMatch(headers, /script-src [^;]*unsafe-inline/)
  assert.throws(() => assetHeaders(html, 'https://user:pass@example.org'))
})

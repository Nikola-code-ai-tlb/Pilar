import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { authenticate } from './auth.ts'

const request = (token) =>
  new Request('https://pilar.example/api/state', {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  })

test('authentication rejects missing credentials and unsafe branch settings before any key request', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected key request')
  })
  await assert.rejects(authenticate({}, request()), { status: 401 })
  for (const NEON_AUTH_URL of ['', 'http://auth.example/db/auth', 'https://user:pass@auth.example/']) {
    await assert.rejects(authenticate({ NEON_AUTH_URL }, request('invalid')), { status: 503 })
  }
  assert.equal(network.mock.callCount(), 0)
})

test('only a signed, current JWT for the configured Neon branch identifies an account', async (t) => {
  const env = { NEON_AUTH_URL: 'https://branch.neonauth.example/neondb/auth/' }
  const origin = new URL(env.NEON_AUTH_URL).origin
  const { publicKey, privateKey } = await generateKeyPair('EdDSA')
  const other = await generateKeyPair('EdDSA')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'neon', alg: 'EdDSA', use: 'sig' }
  const network = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), env.NEON_AUTH_URL + '.well-known/jwks.json')
    return Response.json({ keys: [jwk] })
  })
  const sub = crypto.randomUUID()
  const now = Math.floor(Date.now() / 1000)
  const sign = (override, key = privateKey) =>
    new SignJWT({
      sub,
      aud: origin,
      iss: origin,
      iat: now,
      exp: now + 900,
      ...override,
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: 'neon' })
      .sign(key)
  const token = await sign({ id: sub })
  assert.equal(await authenticate(env, request(token)), sub)
  assert.equal(await authenticate(env, request(token)), sub)
  assert.equal(network.mock.callCount(), 1)
  for (const change of [
    { sub: undefined },
    { sub: 'not-a-user' },
    { id: crypto.randomUUID() },
    { iat: undefined },
    { exp: undefined },
    { exp: now - 1 },
    { iat: now - 1000 },
    { banned: true },
    { aud: 'https://different.example' },
    { iss: 'https://different.example' },
  ]) {
    await assert.rejects(authenticate(env, request(await sign(change))), { status: 401 })
  }
  await assert.rejects(authenticate(env, request(await sign({}, other.privateKey))), { status: 401 })
})

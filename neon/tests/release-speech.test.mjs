import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deploySpeech, speechEndpoint, verifySpeech } from '../../scripts/release-speech.mjs'
import { speak } from '../../speech/engine.mjs'

const env = {
  NEON_API_KEY: crypto.randomUUID(),
  NEON_PROJECT_ID: 'example-project',
  NEON_BRANCH_ID: 'br-example',
  PILAR_AUTH_URL: 'https://ep-example.neonauth.c-1.us-east-2.aws.neon.tech/neondb/auth',
  SPEECH_SECRET: crypto.randomUUID(),
  SPEECH_REVISION: 'a'.repeat(64),
}
const endpoint = 'https://br-example-speech.compute.c-1.us-east-2.aws.neon.tech/'
const api = 'https://console.neon.tech/api/v2/projects/example-project/branches/br-example/functions/speech'
const deployed = (id) => ({ id, status: 'completed', runtime: 'nodejs24', secrets: ['SPEECH_SECRET'] })
const metadata = (id, changes = {}) => ({
  function: {
    slug: 'speech',
    invocation_url: endpoint,
    active_deployment: deployed(id),
    current_deployment: deployed(id),
    ...changes,
  },
})
const zip = new Uint8Array([80, 75, 3, 4])
const pause = async () => {}

test('speech deploy posts only the archive and runtime, then waits for the exact active deployment', async (t) => {
  assert.equal(speechEndpoint(env), endpoint)
  const replies = [
    metadata(1),
    { deployment: { id: 2 } },
    metadata(1, { current_deployment: { id: 2, status: 'building' } }),
    metadata(1, { current_deployment: deployed(2) }),
    metadata(2),
  ]
  const calls = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, 'Bearer ' + env.NEON_API_KEY)
    if (options.method === 'POST') {
      assert.equal(url, api + '/deployments')
      assert.deepEqual([...options.body.keys()], ['zip', 'runtime'])
      assert.equal(options.body.get('runtime'), 'nodejs24')
      assert.deepEqual(new Uint8Array(await options.body.get('zip').arrayBuffer()), zip)
    } else assert.equal(url, api)
    return Response.json(replies.shift())
  })
  await deploySpeech(env, zip, pause)
  assert.equal(replies.length, 0)
  assert.equal(calls.mock.calls.filter((c) => c.arguments[1].method === 'POST').length, 1)
})

test('speech deploy refuses wrong projects, missing secrets, overlapping releases and bad endpoints', async (t) => {
  const invalid = [
    metadata(1, { slug: 'another' }),
    metadata(1, { invocation_url: endpoint.replace('br-example', 'br-staging') }),
    metadata(1, { active_deployment: { ...deployed(1), secrets: [] } }),
    metadata(1, { current_deployment: { id: 2, status: 'building' } }),
    metadata(1, { current_deployment: deployed(2) }),
  ]
  let posts = 0
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    if (options.method === 'POST') posts++
    return Response.json(invalid.shift())
  })
  for (const change of [
    { NEON_API_KEY: '' },
    { NEON_PROJECT_ID: '../example' },
    { NEON_BRANCH_ID: 'br-example/other' },
    { PILAR_AUTH_URL: env.PILAR_AUTH_URL.replace('neon.tech', 'neon.tech.invalid') },
  ])
    await assert.rejects(deploySpeech({ ...env, ...change }, zip, pause))
  assert.equal(invalid.length, 5)
  for (let i = 0; i < 5; i++) await assert.rejects(deploySpeech(env, zip, pause))
  assert.equal(posts, 0)
})

test('failed, superseded and ambiguous deployments stop publication without resubmitting', async (t) => {
  const outcomes = [
    metadata(1, { current_deployment: { id: 2, status: 'failed' } }),
    metadata(3),
    metadata(1),
    null,
  ]
  let posts = 0
  let outcome
  let started
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    if (options.method === 'POST') {
      posts++
      started = true
      if (!outcome) throw new Error('interrupted upload')
      return Response.json({ deployment: { id: 2 } })
    }
    return Response.json(started ? outcome : metadata(1))
  })
  for (outcome of outcomes) {
    started = false
    await assert.rejects(deploySpeech(env, zip, pause))
  }
  assert.equal(posts, outcomes.length)
})

test('a deployment must serve the expected revision on both authenticated speeds', async (t) => {
  let revision = 'b'.repeat(64)
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, endpoint)
    if (!options.headers.Authorization) return new Response(null, { status: 401 })
    assert.equal(options.headers.Authorization, 'Bearer ' + env.SPEECH_SECRET)
    const { language, text, speed } = JSON.parse(options.body)
    const response = await speak(language, text, speed === 'slow')
    response.headers.set('X-Pilar-Speech-Revision', speed === 'slow' ? revision : env.SPEECH_REVISION)
    return response
  })
  await assert.rejects(verifySpeech(env, pause), /verification failed/)
  revision = env.SPEECH_REVISION
  await verifySpeech(env, pause)
})

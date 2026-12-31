import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkSpeech } from '../../scripts/check-speech.mjs'
import { speak } from '../../speech/engine.mjs'

const url = 'https://br-example-speech.compute.c-1.us-east-2.aws.neon.tech/'
const secret = crypto.randomUUID()
const denied = () => new Response(null, { status: 401 })

test('speech smoke check verifies both real eSpeak speeds and word positions without reader data', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    const { speed, language, text } = JSON.parse(options.body)
    calls.push([target, options.method, options.redirect, options.headers.Authorization, speed])
    assert.ok(options.signal instanceof AbortSignal)
    assert.equal(language, 'en')
    assert.equal(text, 'Hello Pilar reader.')
    if (!options.headers.Authorization) return denied()
    const response = await speak(language, text, speed === 'slow')
    response.headers.delete('content-length')
    return response
  })
  await checkSpeech(url, secret)
  assert.deepEqual(calls, [
    [url, 'POST', 'error', undefined, 'native'],
    [url, 'POST', 'error', 'Bearer ' + secret, 'native'],
    [url, 'POST', 'error', 'Bearer ' + secret, 'slow'],
  ])
})

test('invalid endpoints and rejected access checks never receive the bearer', async (t) => {
  const calls = []
  const responses = [new Response('public'), Response.redirect('https://other.invalid/', 307)]
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls.push(options.headers.Authorization)
    return responses.shift()
  })
  for (const target of [
    url.replace('https:', 'http:'),
    url + '?token=x',
    'https://other.invalid/',
    url.replace('br-', 'user@br-'),
  ])
    await assert.rejects(checkSpeech(target, secret), /configuration/)
  await assert.rejects(checkSpeech(url, ''), /configuration/)
  for (let i = 0; i < 2; i++) await assert.rejects(checkSpeech(url, secret), /anonymous access/)
  assert.deepEqual(calls, [undefined, undefined])
})

test('speech check rejects bad timings, invalid WAVs, excessive payloads and identical speeds', async (t) => {
  const sample = await speak('en', 'Hello Pilar reader.', false)
  const wave = Buffer.from(await sample.arrayBuffer())
  const headers = Object.fromEntries(sample.headers)
  const recording = (extra = {}, bytes = wave) => new Response(bytes, { headers: { ...headers, ...extra } })
  const failures = [
    () => recording({ 'x-duration': '1' }),
    () => recording({ 'x-word-marks': '[[0,0],[6,200],[12,200]]' }),
    () => recording({ 'x-word-marks': '[[0,0],[6,200],[12,99999]]' }),
    () => recording({ 'x-word-marks': '[[0,0],[7,200],[12,300]]' }),
    () => recording({ 'x-word-marks': secret }),
    () => recording({}, wave.subarray(1)),
    () => recording({}, Buffer.from(wave).fill(0, 44)),
    () => recording({}, Buffer.alloc(300000)),
    () => Response.redirect('https://other.invalid/'),
    () => {
      throw new Error(secret)
    },
  ]
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    if (!options.headers.Authorization) return denied()
    return failures.length ? failures.shift()() : recording()
  })
  while (failures.length) {
    await assert.rejects(checkSpeech(url, secret), {
      message: 'Speech check failed during native recording.',
    })
  }
  await assert.rejects(checkSpeech(url, secret), /slow recording/)
})

import assert from 'node:assert/strict'
import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import config, { speechRevision } from '../neon.ts'
import preload from '../speech/preload.mjs'
import { speakLocal } from '../local/server.mjs'
import { wordPattern } from '../src/model.ts'
import { profiles, isAvailable } from '../src/languages.ts'
import { wordMatches } from '../src/text.ts'
import { audioKey, narrate, startsFor } from './speech.ts'

const speechUrl = 'https://speech.example.invalid/'
const text = 'Очень красивый дом. И большая машина.'
const lesson = { id: 'sample', paragraphs: [{ text }], words: text.match(wordPattern) }

test('the compact speech function rejects changed voice data and verifies its fallback', async (t) => {
  const data = await readFile(
    new URL('./espeak-ng.data', import.meta.resolve('@echogarden/espeak-ng-emscripten')),
  )
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers, undefined)
    return new Response(urls.length === 1 ? new Uint8Array(data.length) : data)
  })
  const engine = await preload()
  assert.equal(new engine.eSpeakNGWorker().get_samplerate(), 22050)
  assert.deepEqual(
    urls.map((url) => new URL(url).hostname),
    ['cdn.jsdelivr.net', 'unpkg.com'],
  )
})

test('Worker refuses plaintext URLs and missing secrets without sending lesson content', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network call'))
  for (const env of [
    { SPEECH_URL: 'http://speech.example.invalid', SPEECH_SECRET: 'test' },
    { SPEECH_URL: speechUrl, SPEECH_SECRET: '' },
  ])
    await assert.rejects(narrate(env, 'reader', lesson, 'ru'), /speech_configuration/)
  assert.equal(requests.mock.callCount(), 0)
})

test('the Worker rejects speech redirects without sending the bearer token to a second host', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.redirect, 'manual')
    return Response.redirect('https://other.example.invalid/', 307)
  })
  const env = { SPEECH_URL: speechUrl, SPEECH_SECRET: 'test' }
  await assert.rejects(narrate(env, 'reader', lesson, 'ru'), /speech_unavailable/)
  assert.equal(requests.mock.callCount(), 1)
})

test('Neon deployment files alone synthesize the same two timed WAVs as local development', async (t) => {
  // Use an isolated temporary directory outside the project. Missing runtime files
  // must fail the test instead of resolving to the development node_modules.
  const staging = await mkdtempDisposable(join(tmpdir(), 'pilar-speech-'))
  t.after(() => staging.remove())
  const fn = config.functions.speech
  const files = await fn.bundler(fn)
  for (const [name, content] of Object.entries(files)) {
    const destination = join(staging.path, name)
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, content)
  }
  const secret = crypto.randomUUID()
  const prior = process.env.SPEECH_SECRET
  process.env.SPEECH_SECRET = secret
  t.after(() => {
    if (prior === undefined) delete process.env.SPEECH_SECRET
    else process.env.SPEECH_SECRET = prior
  })
  const { default: handler } = await import(pathToFileURL(join(staging.path, 'index.mjs')).href)
  const unauthorized = await handler.fetch(new Request(speechUrl, { method: 'POST', body: 'malformed' }))
  assert.equal(unauthorized.status, 401)
  assert.equal(unauthorized.headers.get('X-Pilar-Speech-Revision'), null)
  const headers = { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }
  assert.equal((await handler.fetch(new Request(speechUrl, { headers }))).status, 405)
  const oversized = new Request(speechUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ language: 'ru', speed: 'native', text: 'a'.repeat(1701) }),
  })
  assert.equal((await handler.fetch(oversized)).status, 400)

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, speechUrl)
    assert.equal(options.redirect, 'manual')
    const wave = await handler.fetch(new Request(url, options))
    assert.equal(wave.status, 200)
    assert.equal(wave.headers.get('X-Pilar-Speech-Revision'), speechRevision(files))
    const marks = JSON.parse(wave.headers.get('X-Word-Marks'))
    assert.deepEqual(
      marks.map(([position]) => position),
      [0, 6, 15, 20, 22, 30],
    )
    return wave
  })
  const recordings = new Map()
  const env = {
    SPEECH_URL: speechUrl,
    SPEECH_SECRET: secret,
    AUDIO: { put: (key, wav) => recordings.set(key, wav) },
  }
  const tracks = await narrate(env, 'reader', lesson, 'ru')
  assert.ok(tracks.slow.duration > tracks.native.duration)
  for (const speed of ['native', 'slow']) {
    const { duration, starts } = tracks[speed]
    const wav = Buffer.from(recordings.get(audioKey('reader', lesson.id, speed)))
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
    assert.equal(wav.readUInt32LE(40) + 44, wav.byteLength)
    assert.equal(duration, (wav.byteLength - 44) / wav.readUInt32LE(28))
    assert.equal(starts.length, lesson.words.length)
    assert(starts.every((s, i) => s >= 0 && s < duration && (!i || starts[i - 1] < s)))
    const local = await speakLocal({ text, language: 'ru', speed })
    assert.deepEqual(local.starts, starts)
    assert(wav.equals(Buffer.from(await local.wave.arrayBuffer())))
  }

  // The deployment strips unused dictionaries. Exercise every base voice as
  // well as explicit overrides so a regional choice cannot silently break it.
  for (const [language, profile] of Object.entries(profiles)) {
    if (!isAvailable(language)) continue
    const text = profile.example.form
    for (const variant of [undefined, ...(profile.variants ?? []).map((v) => v.id)]) {
      const request = new Request(speechUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ language, variant, text, speed: 'native' }),
      })
      const wave = await handler.fetch(request)
      const label = variant ?? language
      assert.equal(wave.status, 200, label)
      const duration = Number(wave.headers.get('X-Duration'))
      const marks = JSON.parse(wave.headers.get('X-Word-Marks'))
      assert.ok(marks.length && duration > 0 && (await wave.arrayBuffer()).byteLength > 44, label)
      const starts = startsFor(text, marks, duration, language)
      assert.equal(starts.length, wordMatches(text, language).length, label)
      assert.ok(
        starts.every((s, i) => s >= 0 && s < duration && (!i || s > starts[i - 1])),
        label,
      )
    }
  }
})

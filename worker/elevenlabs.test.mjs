import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { wordPattern } from '../src/model.ts'
import { profiles, isAvailable } from '../src/languages.ts'
import { elevenVoice } from './elevenlabs.ts'
import { narrate } from './speech.ts'

const text = '📖 Бели стубови. Бели стубови.'
const lesson = {
  id: 'acropolis',
  paragraphs: [{ text: '📖 Бели стубови.' }, { text: 'Бели стубови.' }],
  words: text.match(wordPattern),
  prompt: 'Never include the writing prompt',
}
const settings = {
  ELEVENLABS_API_KEY: 'private-test-key',
  ELEVENLABS_LANGUAGES: 'ru, es, sr',
  SPEECH_URL: 'https://speech.example.invalid/',
  SPEECH_SECRET: 'test-secret',
}
const subscription = 'https://api.elevenlabs.io/v1/user/subscription'
const starter = { status: 'active', tier: 'starter', character_count: 0, character_limit: 30_000 }

// A one-second WAV using the mono PCM header from a bundled lesson.
const wav = Buffer.alloc(48044)
const sample = await readFile('public/audio/es-native.wav')
sample.copy(wav, 0, 0, 44)
wav.writeUInt32LE(wav.length - 8, 4)
wav.writeUInt32LE(24000, 24)
wav.writeUInt32LE(48000, 28)
wav.writeUInt32LE(wav.length - 44, 40)
const characters = Array.from(text)
const recording = {
  audio_base64: wav.toString('base64'),
  alignment: { characters, character_start_times_seconds: characters.map((_, i) => i / 40) },
  normalized_alignment: { characters: ['X'], character_start_times_seconds: [0] },
}

test('each supported language has a candidate and requires explicit opt-in plus a secret', () => {
  for (const lang of Object.keys(profiles).filter(isAvailable)) {
    assert.match(profiles[lang].elevenlabs.id, /^[A-Za-z0-9]{20}$/)
    assert.equal(
      elevenVoice({ ...settings, ELEVENLABS_LANGUAGES: lang }, lang).id,
      profiles[lang].elevenlabs.id,
    )
    assert.equal(elevenVoice({ ...settings, ELEVENLABS_LANGUAGES: '' }, lang), undefined)
    assert.equal(elevenVoice({ ...settings, ELEVENLABS_API_KEY: ' ' }, lang), undefined)
  }
  assert.equal(elevenVoice(settings, 'en'), undefined)
  assert.equal(elevenVoice(settings, 's'), undefined)
  assert.equal(elevenVoice({ ...settings, ELEVENLABS_LANGUAGES: 'constructor' }, 'constructor'), undefined)
})

test('the selected multilingual narrator covers all languages and regional variants', () => {
  const codes = Object.keys(profiles).filter(isAvailable)
  const env = { ...settings, ELEVENLABS_LANGUAGES: codes.join(','), ELEVENLABS_VOICE_MODE: 'premade' }
  const alicia = 'BFd5oBc2DDna33pSi4Gf'
  for (const code of codes) {
    assert.equal(elevenVoice(env, code).id, alicia)
    for (const { id } of profiles[code].variants ?? []) {
      assert.equal(elevenVoice(env, code, id).id, alicia)
    }
  }
  assert.equal(elevenVoice(env, 'es', 'pt-BR'), undefined)
  assert.equal(elevenVoice({ ...env, ELEVENLABS_LANGUAGES: '' }, 'sr'), undefined)
  assert.equal(elevenVoice({ ...env, ELEVENLABS_API_KEY: '' }, 'sr'), undefined)
  assert.equal(elevenVoice({ ...env, ELEVENLABS_VOICE_MODE: 'regional' }, 'sr').id, profiles.sr.elevenlabs.id)
})

test('one timed request stores one private WAV and retains Unicode word positions at both speeds', async (t) => {
  const put = t.mock.fn()
  const requests = t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json(url === subscription ? starter : recording),
  )
  const tracks = await narrate({ ...settings, AUDIO: { put } }, 'reader', lesson, 'sr')
  assert.equal(requests.mock.callCount(), 2)
  const [endpoint, read] = requests.mock.calls[0].arguments
  assert.equal(endpoint, subscription)
  assert.equal(read.body, undefined)
  assert.equal(read.redirect, 'manual')
  assert.equal(new Headers(read.headers).get('xi-api-key'), settings.ELEVENLABS_API_KEY)
  const [url, request] = requests.mock.calls[1].arguments
  assert.equal(
    url,
    'https://api.elevenlabs.io/v1/text-to-speech/' +
      profiles.sr.elevenlabs.id +
      '/with-timestamps?output_format=wav_24000',
  )
  assert.equal(request.redirect, 'manual')
  assert.equal(request.method, 'POST')
  assert.equal(new Headers(request.headers).get('xi-api-key'), settings.ELEVENLABS_API_KEY)
  assert.deepEqual(JSON.parse(request.body), { model_id: 'eleven_v4', language_code: 'sr', text })
  assert.equal(put.mock.callCount(), 1)
  assert.deepEqual(put.mock.calls[0].arguments, [
    'reader/acropolis/native.wav',
    wav,
    { httpMetadata: { contentType: 'audio/wav' } },
  ])
  assert.deepEqual(tracks.native, {
    provider: 'elevenlabs',
    starts: [2, 7, 16, 21].map((i) => i / 40),
    duration: 1,
    url: '/api/audio/acropolis/native',
  })
  assert.deepEqual(tracks.slow, { ...tracks.native, playbackRate: 0.75 })
})

test('no ElevenLabs synthesis or text transmission without a paid plan and available credits', async (t) => {
  const plans = [
    () => Response.json({ ...starter, tier: 'free' }),
    () => Response.json({ ...starter, status: 'past_due' }),
    () => Response.json({ ...starter, character_count: 29999 }),
    () => Response.json({ ...starter, character_count: null }),
    () => Response.redirect('https://example.invalid/', 307),
    () => new Response(null, { status: 401 }),
    () => {
      throw new Error('timeout')
    },
  ]
  const logged = t.mock.method(console, 'warn', () => {})
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push([url, opts.body !== undefined])
    if (url === subscription) return plans.shift()()
    return new Response(wav, {
      headers: { 'X-Duration': '1', 'X-Word-Marks': '[[2,0],[7,250],[16,500],[21,750]]' },
    })
  })
  const count = plans.length
  for (let i = 0; i < count; i++) {
    const result = await narrate({ ...settings, AUDIO: { put: t.mock.fn() } }, 'reader', lesson, 'sr')
    assert.deepEqual(calls.splice(0), [
      [subscription, false],
      [settings.SPEECH_URL, true],
      [settings.SPEECH_URL, true],
    ])
    assert.notEqual(result.native.url, result.slow.url)
    assert.equal(JSON.parse(logged.mock.calls[i].arguments[0]).reason, 'plan')
  }
})

test('invalid or unavailable narration falls back once without forwarding credentials or logging content', async (t) => {
  const failures = [
    () => Response.redirect('https://example.invalid/'),
    () => new Response(null, { status: 429 }),
    () => {
      throw new Error(settings.ELEVENLABS_API_KEY)
    },
    () => Response.json({ ...recording, alignment: null }),
    () =>
      Response.json({
        ...recording,
        alignment: { ...recording.alignment, characters: characters.toReversed() },
      }),
    () =>
      Response.json({
        ...recording,
        alignment: { ...recording.alignment, character_start_times_seconds: characters.map(() => 1) },
      }),
    () => Response.json({ ...recording, audio_base64: wav.subarray(0, 100).toString('base64') }),
    () => Response.json(recording, { headers: { 'Content-Length': '99999999' } }),
  ]
  const logged = t.mock.method(console, 'warn', () => {})
  const requests = []
  const put = t.mock.fn()
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url === subscription) return Response.json(starter)
    if (url !== settings.SPEECH_URL) {
      requests.push('eleven')
      return failures.shift()()
    }
    assert.equal(new Headers(opts.headers).has('xi-api-key'), false)
    requests.push(JSON.parse(opts.body).speed)
    return new Response(wav, {
      headers: { 'X-Duration': '1', 'X-Word-Marks': '[[2,0],[7,250],[16,500],[21,750]]' },
    })
  })
  const count = failures.length
  for (let i = 0; i < count; i++) {
    const result = await narrate({ ...settings, AUDIO: { put } }, 'reader', lesson, 'sr')
    assert.notEqual(result.slow.url, result.native.url)
    assert.deepEqual(requests.splice(0), ['eleven', 'native', 'slow'])
    assert.deepEqual(JSON.parse(logged.mock.calls[i].arguments[0]), {
      event: 'elevenlabs_fallback',
      language: 'sr',
      reason: 'audio',
    })
  }
  assert.equal(put.mock.callCount(), count * 2)
})

test('a storage failure does not trigger another synthesis', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json(url === subscription ? starter : recording),
  )
  const AUDIO = {
    put() {
      throw new Error('storage')
    },
  }
  await assert.rejects(narrate({ ...settings, AUDIO }, 'reader', lesson, 'sr'), /storage/)
  assert.equal(fetch.mock.callCount(), 2)
})

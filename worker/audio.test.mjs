import { getPlatformProxy } from 'wrangler'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { narrate, audioKey } from './speech.ts'
import { wordPattern } from '../src/model.ts'

test('local R2 stores distinct recordings with the matching word timings', async (t) => {
  const { env, dispose } = await getPlatformProxy({ configPath: 'worker/local-r2.json', persist: false })
  t.after(dispose)
  // Use a two-recording eSpeak fixture even when the public starters share one recording.
  const tracks = JSON.parse(await readFile('src/content/sourceAudio.json', 'utf8')).sciencedaily
  const text = tracks.native.starts.map((_, i) => 'word' + i).join(' ')
  const words = Array.from(text.matchAll(wordPattern))
  const buffers = {}
  for (const rate of ['native', 'slow']) buffers[rate] = await readFile('public' + tracks[rate].url)
  // Emulate the Neon Function with actual WAV bodies and known offsets. No network.
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(String(url), 'https://speech.example.invalid/')
    assert.equal(new Headers(opts.headers).get('authorization'), 'Bearer test-secret')
    const rate = JSON.parse(opts.body).speed
    const { starts, duration } = tracks[rate]
    const marks = words.map((w, i) => [w.index, starts[i] * 1000])
    return new Response(buffers[rate], {
      headers: { 'X-Word-Marks': JSON.stringify(marks), 'X-Duration': String(duration) },
    })
  })
  const user = crypto.randomUUID()
  const lesson = { id: crypto.randomUUID(), paragraphs: [{ text }], words }
  const result = await narrate(
    { AUDIO: env.AUDIO, SPEECH_URL: 'https://speech.example.invalid/', SPEECH_SECRET: 'test-secret' },
    user,
    lesson,
    'ru',
  )
  for (const speed of ['slow', 'native']) {
    const object = await env.AUDIO.get(audioKey(user, lesson.id, speed))
    assert.equal(object.httpMetadata.contentType, 'audio/wav')
    assert.deepEqual(Buffer.from(await object.arrayBuffer()), buffers[speed])
    assert.deepEqual(result[speed].starts, tracks[speed].starts)
  }
  assert.ok(result.slow.duration > result.native.duration)
})

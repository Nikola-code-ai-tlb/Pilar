// Node 24. Run without options for an offline plan, including timing checks.
// --render-commercial requires ELEVENLABS_API_KEY and an authorized paid workspace.
// --apply reads only completed cached responses, preserves old audio and updates the two manifests.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { starter } from '../src/starter.ts'
import { readings } from '../src/content/readings.ts'
import { annotate } from '../src/content/lexicon.ts'
import { wordMatches } from '../src/text.ts'
import { elevenRecording, hasNarrationCredits } from '../worker/elevenlabs.ts'
import { startsFor } from '../worker/speech.ts'

const args = process.argv.slice(2)
const mode = args[0] || '--plan'
assert(args.length <= 1 && ['--plan', '--render-commercial', '--apply'].includes(mode))
const root = fileURLToPath(new URL('../', import.meta.url))
const cache = join(root, 'tmp', 'alicia-public')
const voice = 'BFd5oBc2DDna33pSi4Gf'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const codes = ['es', 'fr', 'de', 'it', 'ru']
const samples = codes.map((code) => {
  const reading = code === 'ru' ? readings[13] : starter({ target_lang: code, id: 'sample-' + code })
  const text = reading.paragraphs.map((p) => p.text).join(' ')
  const words = code === 'ru' ? reading.paragraphs.flatMap((p) => annotate(p.text)) : reading.words
  assert.deepEqual(
    wordMatches(text, code).map((w) => w.text),
    words.map((w) => w.word_surface),
  )
  const fingerprint = hash(JSON.stringify([voice, code, text]))
  return {
    code,
    text,
    words: words.length,
    fingerprint,
    path: join(cache, code + '-' + fingerprint.slice(0, 12) + '.json'),
  }
})
// Refuse to send anything except the five reviewed, bundled public passages.
assert.equal(
  hash(JSON.stringify(samples.map((s) => s.text))),
  'b1cac10a052dc30c354434e4cb804c070dcc604880d7f717cb15c42de7b98f8c',
)
const pretty = (value) => JSON.stringify(value, null, 2) + '\n'
function writeAtomic(path, contents) {
  const file = path + '.' + randomUUID() + '.tmp'
  writeFileSync(file, contents, { flag: 'wx' })
  renameSync(file, path)
}
function makeTracks(sample, marks, duration, digest) {
  const starts = startsFor(sample.text, marks, duration, sample.code)
  assert.equal(starts.length, sample.words)
  assert(Number.isFinite(duration) && duration > 0)
  assert(starts.every((s, i) => s >= 0 && s < duration && (!i || starts[i - 1] < s)))
  const url = '/audio/' + sample.code + '-alicia-' + digest.slice(0, 12) + '.wav'
  const native = { url, duration, starts }
  return { native, slow: { ...native, playbackRate: 0.75 } }
}
function load(sample) {
  const item = JSON.parse(readFileSync(sample.path, 'utf8'))
  assert.equal(item.fingerprint, sample.fingerprint)
  const wave = Buffer.from(item.audio, 'base64')
  assert.equal(hash(wave), item.digest)
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wave.toString('ascii', 8, 12), 'WAVE')
  assert(wave.length >= 44 + Math.round(item.duration * 48000))
  assert.equal(item.marks.length, Array.from(sample.text).length)
  const tracks = makeTracks(sample, item.marks, item.duration, item.digest)
  return { wave, tracks, path: join(root, 'public', tracks.native.url) }
}
const total = samples.reduce((n, s) => n + s.text.length, 0)
console.log(samples.length + ' public readings, ' + total + ' characters. Mode ' + mode)
let key
if (mode === '--render-commercial') {
  const remaining = samples.reduce((n, s) => n + (existsSync(s.path) ? 0 : s.text.length), 0)
  if (remaining > 0) {
    key = process.env.ELEVENLABS_API_KEY?.trim()
    assert(key, 'A paid workspace key is required for rendering.')
    assert(await hasNarrationCredits(key, remaining), 'Unable to confirm a paid plan with enough credits.')
  }
}
for (const sample of samples) {
  const { code, text, fingerprint, path } = sample
  if (!existsSync(path)) {
    if (mode === '--plan') {
      // Pure alignment exercise. Never reuse synthetic timing data in an actual recording.
      const marks = Array.from(text, (_, i) => [i, i * 50])
      makeTracks(sample, marks, marks.length / 20, fingerprint)
      console.log(code, text.length, 'characters,', sample.words, 'words, uncached')
      continue
    }
    if (mode === '--apply') throw Error('Missing cached recording for ' + code)
    assert(mode === '--render-commercial' && key)
    mkdirSync(cache, { recursive: true })
    const { wave, duration, marks } = await elevenRecording({ key, id: voice }, code, text)
    writeAtomic(
      path,
      JSON.stringify({ fingerprint, marks, duration, digest: hash(wave), audio: wave.toString('base64') }),
    )
  }
  const { tracks } = load(sample)
  console.log(
    code,
    tracks.native.duration.toFixed(2) + 's,',
    tracks.native.starts.length,
    'words,',
    tracks.native.url,
  )
}
if (mode === '--apply') {
  const starters = join(root, 'src/content/starters.json')
  const recordings = join(root, 'src/content/recordings.json')
  const other = JSON.parse(readFileSync(starters, 'utf8'))
  const ru = JSON.parse(readFileSync(recordings, 'utf8'))
  assert.equal(ru[13].native.starts.length, samples.at(-1).words)
  for (const s of samples) {
    const { path, wave, tracks } = load(s)
    if (existsSync(path)) assert(readFileSync(path).equals(wave))
    else writeAtomic(path, wave)
    if (s.code === 'ru') ru[13] = tracks
    else other[s.code] = tracks
  }
  // Existing filenames stay intact for guest libraries with previously saved timelines.
  writeAtomic(starters, pretty(other))
  writeAtomic(recordings, pretty(ru))
  console.log('Installed five public samples and synchronized word timings.')
}

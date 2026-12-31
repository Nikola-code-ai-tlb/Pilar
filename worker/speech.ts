import type { AudioTrack, Lesson, Speed } from '../src/model.ts'
import { wordMatches } from '../src/text.ts'
import { artworkKey, legacyArtworkKey } from './artwork.ts'
import { elevenRecording, elevenVoice, hasNarrationCredits } from './elevenlabs.ts'

export function audioKey(user: string, id: string, recording: Speed | 'elevenlabs') {
  return user + '/' + id + '/' + recording + '.wav'
}

// A replacement has fresh object keys. Never remove the previously released edition.
export async function discardAudio(env: Env, user: string, ids: string[]) {
  if (!ids.length) return
  const keys = ids.flatMap((id) => [
    audioKey(user, id, 'native'),
    audioKey(user, id, 'slow'),
    audioKey(user, id, 'elevenlabs'),
    artworkKey(user, id),
    legacyArtworkKey(user, id),
  ])
  try {
    await env.AUDIO.delete(keys)
  } catch {
    console.warn(JSON.stringify({ event: 'audio_cleanup_failed', count: keys.length }))
  }
}

// eSpeak reports one-based Unicode positions, converted to zero-based positions by the speech function.
// Snap to reader tokens, skipping extra speech events in compound words and interpolating omissions.
export function startsFor(text: string, marks: number[][], duration: number, language?: string) {
  const starts: number[] = []
  let i = 0
  let index = 0
  let point = 0
  for (const m of wordMatches(text, language)) {
    const start = point + Array.from(text.slice(index, m.index)).length
    const end = start + Array.from(m.text).length
    index = m.index + m.text.length
    point = end
    while (i < marks.length && marks[i][0] < start) i++
    starts.push(i < marks.length && marks[i][0] < end ? marks[i][1] / 1000 : -1)
  }
  let last = -1
  for (let j = 0; j <= starts.length; j++) {
    const value = j === starts.length ? duration : starts[j]
    const before = starts[last] ?? 0
    if (value < 0 || (j < starts.length && value >= duration) || (last >= 0 && value <= before)) continue
    for (let k = last + 1; k < j; k++) starts[k] = before + ((value - before) * (k - last)) / (j - last)
    last = j
  }
  return starts
}

async function record(
  env: Env,
  user: string,
  lesson: Lesson,
  text: string,
  language: string,
  speed: Speed,
  variant?: string,
) {
  const endpoint = new URL(env.SPEECH_URL)
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || !env.SPEECH_SECRET?.trim())
    throw new Error('speech_configuration')
  const response = await fetch(endpoint.href, {
    method: 'POST',
    // Workers supports manual redirects. Reject the 3xx below without forwarding the bearer token.
    redirect: 'manual',
    headers: { Authorization: 'Bearer ' + env.SPEECH_SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language, speed, variant }),
    signal: AbortSignal.timeout(30000),
  }).catch((cause: unknown) => {
    throw new Error('speech_transport', { cause })
  })
  if (!response.ok || !response.body) throw new Error('speech_unavailable')
  const marks: number[][] = JSON.parse(response.headers.get('X-Word-Marks') ?? '[]')
  const duration = Number(response.headers.get('X-Duration'))
  const starts = startsFor(text, marks, duration, language)
  if (!marks.length || !Number.isFinite(duration) || duration <= 0 || starts.length !== lesson.words.length)
    throw new Error('speech_alignment')
  // A bounded passage is buffered because the gateway can remove Content-Length on streamed bodies.
  await env.AUDIO.put(audioKey(user, lesson.id, speed), await response.arrayBuffer(), {
    httpMetadata: { contentType: 'audio/wav' },
  })
  return { duration, starts, url: '/api/audio/' + lesson.id + '/' + speed }
}

export async function narrate(env: Env, user: string, lesson: Lesson, language: string, variant?: string) {
  const text = lesson.paragraphs.map((p) => p.text).join(' ')
  const voice = elevenVoice(env, language, variant)
  if (voice && text.trim() && text.length <= 1700) {
    // At most one paid attempt per lesson. Keep R2 failures outside the fallback.
    const available = await hasNarrationCredits(voice.key, text.length).catch(() => false)
    const recording = available ? await elevenRecording(voice, language, text).catch(() => null) : null
    if (recording) {
      const { wave, duration, marks } = recording
      const starts = startsFor(text, marks, duration, language)
      if (starts.length === lesson.words.length && starts.length > 0) {
        await env.AUDIO.put(audioKey(user, lesson.id, 'native'), wave, {
          httpMetadata: { contentType: 'audio/wav' },
        })
        const native: AudioTrack = {
          duration,
          starts,
          url: '/api/audio/' + lesson.id + '/native',
          provider: 'elevenlabs',
        }
        return { native, slow: { ...native, playbackRate: 0.75 } }
      }
    }
    console.warn(
      JSON.stringify({ event: 'elevenlabs_fallback', language, reason: available ? 'audio' : 'plan' }),
    )
  }
  const native = await record(env, user, lesson, text, language, 'native', variant)
  const slow = await record(env, user, lesson, text, language, 'slow', variant)
  return { native, slow }
}

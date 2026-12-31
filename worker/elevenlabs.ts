import { Buffer } from 'node:buffer'
import { isAvailable, profiles, variantFor } from '../src/languages.ts'

// Both the Worker secret and an explicit language selection are required.
export function elevenVoice(env: Env & { ELEVENLABS_API_KEY?: string }, language: string, variant?: string) {
  const key = env.ELEVENLABS_API_KEY?.trim()
  if (!key || !isAvailable(language)) return
  if (!env.ELEVENLABS_LANGUAGES?.split(',').some((code) => code.trim() === language)) return
  const choice = variantFor(language, variant)
  if (variant !== undefined && !choice) return
  // One multilingual narrator keeps the sample and connected voices consistent.
  // Always send the target language, regardless of the narrator's default accent.
  const voice =
    env.ELEVENLABS_VOICE_MODE === 'premade'
      ? profiles.en.elevenlabs
      : (choice?.elevenlabs ?? profiles[language].elevenlabs)
  return { key, id: voice.id }
}

// Check the same key used for speech before sending any learner text. A downgrade,
// a missing User Read permission or an exhausted plan must keep lessons working.
export async function hasNarrationCredits(key: string, characters: number) {
  const response = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': key },
    // Workers accepts manual redirects. The status check rejects 3xx without forwarding the key.
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) return false
  const plan = await response.json<{
    tier?: string
    status?: string
    character_count?: number
    character_limit?: number
  }>()
  const used = plan.character_count
  const limit = plan.character_limit
  return (
    plan.status === 'active' &&
    !!plan.tier &&
    ['starter', 'creator', 'pro', 'scale', 'business', 'enterprise'].includes(plan.tier) &&
    typeof used === 'number' &&
    typeof limit === 'number' &&
    Number.isSafeInteger(used) &&
    Number.isSafeInteger(limit) &&
    used >= 0 &&
    limit - used >= characters
  )
}

// The API wraps a mono WAV and character timings in one JSON response. Bound the
// decoded HTTP body even when the server does not supply a Content-Length.
async function readRecording(response: Response) {
  const limit = 10 * 1024 * 1024
  if (!response.body || Number(response.headers.get('Content-Length')) > limit)
    throw new Error('speech_unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let json = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) throw new Error('speech_unavailable')
      json += decoder.decode(value, { stream: true })
    }
    return JSON.parse(json + decoder.decode())
  } finally {
    await reader.cancel().catch(() => {})
  }
}

// Use the actual audio length, including pauses after the last spoken character.
function durationOf(wave: Buffer) {
  if (wave.toString('latin1', 0, 4) !== 'RIFF' || wave.toString('latin1', 8, 12) !== 'WAVE')
    throw new Error('speech_format')
  let pcm = false
  for (let pos = 12; pos + 8 <= wave.length;) {
    const chunk = wave.toString('latin1', pos, pos + 4)
    const size = wave.readUInt32LE(pos + 4)
    const start = pos + 8
    if (start + size > wave.length) break
    if (chunk === 'fmt ' && size >= 16) {
      pcm =
        wave.readUInt16LE(start) === 1 &&
        wave.readUInt16LE(start + 2) === 1 &&
        wave.readUInt32LE(start + 4) === 24000 &&
        wave.readUInt16LE(start + 14) === 16
    }
    if (chunk === 'data' && pcm && size > 0 && size % 2 === 0) return size / 48000
    pos = start + size + (size % 2)
  }
  throw new Error('speech_format')
}

export async function elevenRecording(voice: { key: string; id: string }, language: string, text: string) {
  const url =
    'https://api.elevenlabs.io/v1/text-to-speech/' + voice.id + '/with-timestamps?output_format=wav_24000'
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
    headers: { 'xi-api-key': voice.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model_id: 'eleven_v4', language_code: language, text }),
  })
  if (!response.ok) throw new Error('speech_unavailable')
  const { audio_base64, alignment } = await readRecording(response)
  if (typeof audio_base64 !== 'string') throw new Error('speech_format')
  const wave = Buffer.from(audio_base64, 'base64')
  const duration = durationOf(wave)

  // Normalized text may expand numbers and no longer match the reader's tokens.
  const chars = Array.from(text)
  const times = alignment?.character_start_times_seconds
  if (
    !Array.isArray(alignment?.characters) ||
    !Array.isArray(times) ||
    times.length !== chars.length ||
    alignment.characters.length !== chars.length ||
    chars.some((c, i) => c !== alignment.characters[i]) ||
    times.some((s, i) => !Number.isFinite(s) || s < 0 || s > duration || (i && s < times[i - 1])) ||
    times.at(-1) === times[0]
  )
    throw new Error('speech_alignment')
  const marks = times.map((s, i) => [i, s * 1000])
  return { wave, duration, marks }
}

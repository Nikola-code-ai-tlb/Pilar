import synthesize from './synthesize.mjs'
import voices from './voices.mjs'

let initialized
async function initialize() {
  const engine = await synthesize()
  return new engine.eSpeakNGWorker()
}

export async function speak(language, text, slow, variant) {
  if (!Object.hasOwn(voices, language)) throw new Error('Unsupported voice')
  const profile = voices[language]
  if (variant !== undefined && (typeof variant !== 'string' || !Object.hasOwn(profile.variants, variant)))
    throw new Error('Unsupported voice')
  const name = variant === undefined ? profile.voice : profile.variants[variant]
  const voice = await (initialized ??= initialize().catch((error) => {
    initialized = undefined
    throw error
  }))
  // Synthesis is synchronous after initialization. Requests cannot switch voices mid-recording.
  if (voice.set_voice('', name) !== 0) throw new Error('Unsupported voice')
  voice.set_rate(slow ? 120 : 160)
  const chunks = []
  const marks = []
  let count = 0
  voice.synthesize(text, (samples, events) => {
    chunks.push(samples)
    count += samples.length
    for (const e of events) if (e.type === 'word') marks.push([e.text_position - 1, e.audio_position])
  })
  if (count === 0 || marks.length === 0) throw new Error('No speech')
  const hz = voice.get_samplerate()
  const wave = new Uint8Array(44 + count * 2)
  const view = new DataView(wave.buffer)
  const encoder = new TextEncoder()
  wave.set(encoder.encode('RIFF'), 0)
  view.setUint32(4, 36 + count * 2, true)
  wave.set(encoder.encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, hz, true)
  view.setUint32(28, hz * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  wave.set(encoder.encode('data'), 36)
  view.setUint32(40, count * 2, true)
  const pcm = new Int16Array(wave.buffer, 44)
  let index = 0
  for (const chunk of chunks) {
    pcm.set(chunk, index)
    index += chunk.length
  }
  return new Response(wave, {
    headers: {
      'Content-Type': 'audio/wav',
      'Content-Length': String(wave.length),
      'X-Word-Marks': JSON.stringify(marks),
      'X-Duration': String(count / hz),
      'Cache-Control': 'no-store',
    },
  })
}

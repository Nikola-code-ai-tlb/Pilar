import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { wordMatches } from '../src/text.ts'
import { elevenVoice, hasNarrationCredits } from '../worker/elevenlabs.ts'
import { narrate } from '../worker/speech.ts'

// Read-only by default. --synthesize spends credits on one short, fixed
// passage with the real Worker code. No reader data or R2 access is needed.
const text = 'Трг је миран. На клупи поред реке читам књигу.'
const language = 'sr'

async function verify() {
  const key = process.env.ELEVENLABS_API_KEY?.trim()
  if (!key) throw new Error('missing key')
  const config = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync('wrangler.jsonc', 'utf8'))
  if (config.error) throw new Error('invalid config')
  const env = { ...config.config.vars, ELEVENLABS_API_KEY: key }
  if (!elevenVoice(env, language)) throw new Error('voice disabled')
  if (!(await hasNarrationCredits(key, text.length))) throw new Error('plan unavailable')
  console.log('ElevenLabs confirmed an active paid plan and credits for the sample.')
  if (process.argv[2] !== '--synthesize') return
  let bytes = 0
  env.AUDIO = {
    put: async (_path, body) => {
      bytes = body.byteLength
    },
  }
  const words = wordMatches(text, language)
  const lesson = { id: 'speech-check', paragraphs: [{ text }], words }
  const { native, slow } = await narrate(env, 'preview', lesson, language)
  if (
    native.provider !== 'elevenlabs' ||
    bytes <= 44 ||
    native.url !== slow.url ||
    slow.playbackRate !== 0.75 ||
    native.starts.length !== words.length ||
    native.starts.some((t, i) => !(t >= 0 && t < native.duration && (!i || t > native.starts[i - 1])))
  )
    throw new Error('invalid narration')
  console.log('Verified a timed ElevenLabs recording at both speeds with ' + words.length + ' words.')
}

try {
  await verify()
} catch {
  console.error(
    'Narration check failed. Check the selected voice, paid plan, remaining credits and key permissions.',
  )
  process.exitCode = 1
}

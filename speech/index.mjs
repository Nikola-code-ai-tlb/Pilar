import { timingSafeEqual } from 'node:crypto'
import { speak } from './engine.mjs'
import voices from './voices.mjs'
import revision from './revision.mjs'

const secret = process.env.SPEECH_SECRET
if (!secret?.trim()) throw new Error('SPEECH_SECRET is required')
const expected = Buffer.from('Bearer ' + secret)

// Only the Worker calls this endpoint. Authenticate before reading input or loading voices.
export default {
  async fetch(request) {
    const token = Buffer.from(request.headers.get('Authorization') ?? '')
    if (token.length !== expected.length || !timingSafeEqual(token, expected)) {
      return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } })
    }
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json')
      return new Response(null, { status: 415 })
    if (Number(request.headers.get('Content-Length')) > 16384) return new Response(null, { status: 413 })
    const { language, text, speed, variant } = (await request.json().catch(() => null)) ?? {}
    if (
      typeof language !== 'string' ||
      !Object.hasOwn(voices, language) ||
      (variant !== undefined &&
        (typeof variant !== 'string' || !Object.hasOwn(voices[language].variants, variant))) ||
      typeof text !== 'string' ||
      text.length > 1700 ||
      !text.trim() ||
      !['slow', 'native'].includes(speed)
    )
      return new Response(null, { status: 400 })
    const response = await speak(language, text, speed === 'slow', variant)
    if (revision) response.headers.set('X-Pilar-Speech-Revision', revision)
    return response
  },
}

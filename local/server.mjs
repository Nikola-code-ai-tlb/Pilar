// Local development and vite preview only. Never included in the client or Worker.
import { localTransport } from '../worker/connectors/local.mts'
import { SourceError } from '../worker/connectors/network.ts'
import { selectArticle } from '../worker/sources.ts'
import { calibrate, compose } from '../worker/curriculum.ts'
import { gradePractice } from '../worker/grading.ts'
import { levels } from '../src/model.ts'
import { startsFor } from '../worker/speech.ts'
import { publisherImage } from '../worker/artwork.ts'
import { localAI } from './ollama.mjs'
import { isAvailable, languageSelectionIssue, variantFor } from '../src/languages.ts'

export async function speakLocal({ text, language, speed, variant }) {
  if (
    typeof text !== 'string' ||
    !text.length ||
    text.length > 5000 ||
    !isAvailable(language) ||
    (variant !== undefined && !variantFor(language, variant))
  )
    throw new SourceError(400, 'Check the text and voice language.')
  const { speak } = await import('../speech/engine.mjs')
  const wave = await speak(language, text, speed === 'slow', variant)
  const duration = Number(wave.headers.get('x-duration'))
  const starts = startsFor(text, JSON.parse(wave.headers.get('x-word-marks')), duration, language)
  return { wave, starts, duration }
}
// Keep large publisher images out of localStorage and URLs out of the browser.
const illustrations = new Map()

export async function generateLocal({ track, memory, options }, signal) {
  if (!track || !memory || !options) throw new SourceError(400, 'Check your language settings.')
  const issue = languageSelectionIssue(track)
  if (issue) throw new SourceError(400, issue)
  const plan = calibrate(track, memory, options.replace?.day)
  const source = await selectArticle(
    track,
    memory.recent.map((r) => r.source_url),
    plan.words,
    options,
    localTransport,
  )
  const { sourceImage, ...lesson } = await compose(localAI(signal), track, memory, options, source)
  if (sourceImage) {
    const cover = await publisherImage(lesson, sourceImage, localTransport).catch(() => undefined)
    if (cover) {
      if (illustrations.size >= 16) illustrations.delete(illustrations.keys().next().value)
      illustrations.set(lesson.id, cover)
      lesson.artwork = 'publisher'
    }
  }
  return lesson
}

export async function handleLocal(req, res) {
  const send = (code, content) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(content))
  }
  // A Vite server may be bound to a LAN interface. Only allow loopback,
  // same-origin requests originating from the application.
  const host = req.headers.host
  if (
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
    !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host) ||
    req.headers.origin !== 'http://' + host ||
    req.method !== 'POST' ||
    req.headers['x-pilar-local'] !== '1' ||
    req.headers['content-type'] !== 'application/json'
  ) {
    return send(403, { error: 'Open Pilar on localhost to use local sources.' })
  }
  const abort = new AbortController()
  res.once('close', () => abort.abort())
  try {
    const chunks = []
    let size = 0
    for await (const part of req) {
      size += part.length
      if (size > 400000) return send(413, { error: 'Choose a shorter excerpt.' })
      chunks.push(part)
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (req.url === '/artwork') {
      const cover = illustrations.get(input.id)
      if (!cover) return send(404, { error: 'Image unavailable.' })
      res.writeHead(200, {
        'Content-Type': cover.mime,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(cover.bytes)
      return
    }
    if (req.url === '/review') {
      const { track, lesson, entry } = input
      if (
        size > 48000 ||
        !track ||
        languageSelectionIssue(track) ||
        !levels.includes(lesson?.cefr) ||
        typeof entry?.writing !== 'string' ||
        entry.writing.length > 1000
      )
        return send(400, { error: 'Check your practice answers.' })
      // A cold model can spend more than a minute loading before its first answer.
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(120000)])
      const review = await gradePractice(localAI(signal), track, lesson, entry, 120000)
      return send(200, { review })
    }
    if (req.url === '/speech') {
      const { wave, starts, duration } = await speakLocal(input)
      const data = Buffer.from(await wave.arrayBuffer())
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'no-store',
        'Content-Length': data.length,
        'X-Duration': String(duration),
        'X-Starts': JSON.stringify(starts),
      })
      res.end(data)
      return
    }
    if (req.url !== '/lesson') return send(404, { error: 'Unknown operation.' })
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(600000)])
    const lesson = await generateLocal(input, signal)
    send(200, { lesson })
  } catch (error) {
    if (res.destroyed) return
    if (error instanceof SourceError) return send(error.status, { error: error.message })
    if (error instanceof SyntaxError) return send(400, { error: 'Check the article and try again.' })
    if (error.message === 'fetch failed' || error.message.startsWith('Local language model'))
      return send(503, { error: 'Start Ollama with gemma4:e4b to create a new local lesson.' })
    console.warn('Local lesson error', error.name, error.message.slice(0, 80))
    send(502, { error: 'Could not finish the lesson. Try another article or a shorter passage.' })
  }
}

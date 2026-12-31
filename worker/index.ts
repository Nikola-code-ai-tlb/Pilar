import {
  type Entry,
  type HistoryEntry,
  type Track,
  type Preferences,
  type Topic,
  type ConnectorId,
  type SourceOptions,
  type Lesson,
  connectors,
  topics,
  levels,
  orderFor,
} from '../src/model.ts'
import { isAvailable, languageSelectionIssue } from '../src/languages.ts'
import { needsTranslation } from '../src/translationQuality.ts'
import { Account, ApiError } from './database.ts'
import { billingCheckout, billingPortal, billingStatus } from './billing.ts'
import { billingOriginAllowed } from './billingPlan.ts'
import { checkoutMarket } from './markets.ts'
import { billingWebhook } from './billingWebhook.ts'
import { isProductionHost, productionOrigin } from './domains.ts'
import { runSchedule } from './scheduler.ts'
import { authenticate } from './auth.ts'
import { cleanAudio, deletion, reportLesson, requireVerified } from './accounts.ts'
import { compose, translateLesson, type Memory } from './curriculum.ts'
import { gradePractice } from './grading.ts'
import { orderedConnectors, SourceError } from './sources.ts'
import { clean } from './connectors/extract.ts'
import { publicUrl } from './connectors/network.ts'
import { audioKey, discardAudio, narrate } from './speech.ts'
import { artworkResponse, saveArtwork } from './artwork.ts'
import { refreshArchivedCovers } from './archiveArtwork.ts'

function requireInput(ok: unknown, message = 'Invalid input.'): asserts ok {
  if (!ok) throw new ApiError(400, message)
}
function uuid(id: string) {
  requireInput(typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id))
  return id
}

const connector = (id: unknown): id is ConnectorId => connectors.some((c) => c.id === id)

export function validatePreferences(source_preferences: Preferences, topic_tags: Topic[]) {
  requireInput(
    source_preferences && typeof source_preferences === 'object' && !Array.isArray(source_preferences),
  )
  for (const [key, value] of Object.entries(source_preferences)) {
    requireInput(
      connector(key) && ['active', 'hidden', 'prioritized'].includes(value),
      'Invalid source preference.',
    )
  }
  requireInput(
    Array.isArray(topic_tags) && topic_tags.every((topic) => topics.includes(topic)),
    'Invalid topic.',
  )
  return { source_preferences, topic_tags: [...new Set(topic_tags)] }
}

function sourceOptions(track: Track, input: SourceOptions, replace?: Lesson): SourceOptions {
  const id = input.connector_id
  requireInput(id === undefined || connector(id), 'Choose an available connector.')
  let custom: SourceOptions['custom']
  if (input.custom !== undefined) {
    requireInput(input.custom && typeof input.custom === 'object' && (!id || id === 'custom'))
    const { url, text } = input.custom
    requireInput(
      (url === undefined || typeof url === 'string') && (text === undefined || typeof text === 'string'),
    )
    requireInput(Boolean(url?.trim()) !== Boolean(text?.trim()), 'Paste either an article URL or text.')
    if (url?.trim()) {
      const address = url.trim()
      requireInput(
        /^https?:\/\//i.test(address) && !/[\r\n\t]/.test(address),
        'Use a complete public article URL.',
      )
      custom = { url: publicUrl(address).href }
    } else {
      const snippet = text?.trim() ?? ''
      requireInput(
        snippet.length <= 50000 && clean(snippet).length >= 20 && /\p{L}/u.test(snippet),
        'Paste 20 to 50,000 characters of readable text.',
      )
      custom = { text: snippet }
    }
  }
  requireInput(id !== 'custom' || custom, 'Paste an article URL or text.')
  const connector_id = custom ? 'custom' : id
  if (connector_id && track.source_preferences?.[connector_id] === 'hidden')
    throw new ApiError(409, 'This source is hidden. Enable it before using it.')
  if (!connector_id && !orderedConnectors(track, {}, () => 0).length)
    throw new ApiError(
      409,
      'No active sources match this track. Enable a source or broaden your topic filters.',
    )
  // Only a current edition loaded by this account can designate a swap.
  return { connector_id, custom, replace }
}

export function validateTrack(t: Track): Track {
  requireInput(t && t.cron_schedule)
  const {
    id,
    target_lang,
    language_variant,
    baseline_cefr,
    known_langs,
    path_topic,
    goal_spec,
    total_goal_days,
  } = t
  const { time, timezone, minutes } = t.cron_schedule
  requireInput(levels.includes(baseline_cefr))
  const issue = languageSelectionIssue(t)
  if (issue) throw new ApiError(400, issue)
  requireInput(known_langs.length <= 3, 'Choose one to three languages you know.')
  requireInput(topics.includes(path_topic as Topic))
  const preferences = validatePreferences(t.source_preferences ?? {}, t.topic_tags ?? [path_topic as Topic])
  requireInput(
    typeof goal_spec === 'string' && goal_spec.trim() && goal_spec.length <= 500,
    'Enter a goal up to 500 characters.',
  )
  requireInput(Number.isInteger(total_goal_days) && total_goal_days > 0 && total_goal_days <= 3650)
  requireInput(Number.isInteger(minutes) && minutes > 0 && minutes <= 120)
  requireInput(typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time))
  requireInput(typeof timezone === 'string' && timezone.length < 100 && !/^[+-]/.test(timezone))
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
  } catch {
    throw new ApiError(400, 'Invalid timezone.')
  }
  return {
    ...preferences,
    paused: false,
    id: uuid(id),
    target_lang,
    ...(language_variant && { language_variant }),
    baseline_cefr,
    known_langs,
    path_topic,
    goal_spec,
    total_goal_days,
    architectural_order: orderFor(baseline_cefr),
    cron_schedule: { time, timezone, minutes },
  }
}

async function publish(
  env: Env,
  account: Account,
  track: Track,
  memory: Memory,
  options: SourceOptions & { extra?: boolean } = {},
  lease?: string,
) {
  if (!lease) await account.reserveGeneration(!options.replace && track.total_goal_days > 1, billingStatus)
  const { sourceImage, ...edition } = await compose(env.AI, track, memory, options)
  if (!connector(edition.connector_id) || track.source_preferences?.[edition.connector_id] === 'hidden')
    throw new ApiError(409, 'Source unavailable. Please choose another.')
  try {
    edition.audio = await narrate(env, account.user, edition, track.target_lang, track.language_variant)
    edition.artwork = await saveArtwork(env, account.user, edition, sourceImage)
  } catch (e) {
    await discardAudio(env, account.user, [edition.id])
    throw e
  }
  try {
    const foundation = !options.replace && edition.day === 1 ? track : undefined
    if (options.extra && options.replace) return await account.publishExtra(edition, options.replace.id)
    return await account.publish(edition, foundation, options.replace?.id, lease)
  } catch (e) {
    // A rejected transaction is safe to clean up. A network timeout might have committed.
    if (e instanceof ApiError) await discardAudio(env, account.user, [edition.id])
    throw e
  }
}

async function record(env: Env, account: Account, input: HistoryEntry, review = false) {
  const lesson = await account.lesson(uuid(input.lesson_id))
  const { answers, writing, shadowed } = input
  requireInput(
    Array.isArray(answers) &&
      answers.length === 3 &&
      answers.every((a, i) => Number.isInteger(a) && a >= 0 && a < lesson.questions[i].options.length),
  )
  requireInput(typeof writing === 'string' && writing.length <= 5000 && typeof shadowed === 'boolean')
  requireInput(typeof review === 'boolean' && (!review || writing.length <= 1000))
  const missed_grammar = lesson.questions.filter((q, i) => answers[i] !== q.answer).map((q) => q.concept)
  const entry: HistoryEntry = {
    lesson_id: lesson.id,
    answers,
    writing,
    shadowed,
    missed_grammar,
    comprehension_score: 3 - missed_grammar.length,
    completed_at: new Date().toISOString(),
  }
  if (review) {
    const profile = await account.reserveReview(lesson.track_id)
    entry.review = profile ? await gradePractice(env.AI, profile, lesson, entry) : { issue: 'limit' }
  }
  await account.saveResult(lesson, entry)
  return { entry }
}

async function save(account: Account, input: Entry) {
  const lesson = await account.lesson(uuid(input.lesson_id))
  const { id, mastery_status } = input
  requireInput(['new', 'learning', 'mastered'].includes(mastery_status))
  const word = lesson.words.find(
    (w) =>
      w.word_surface === input.word_surface &&
      w.cloze_sentence === input.cloze_sentence &&
      w.source_sentence === input.source_sentence,
  )
  requireInput(word, 'Choose a word from this lesson.')
  const entry = {
    ...word,
    id: uuid(id),
    mastery_status,
    lesson_id: lesson.id,
    connector_source: lesson.connector_source,
  }
  await account.saveWord(lesson, entry)
  return { entry }
}

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })

// Never return or log raw provider errors, which can include credentials or learner input.
const unavailable = new Map([
  ['invalid_draft', 'The generated lesson was incomplete. Please try again.'],
  ['missing_token_gloss', 'Some vocabulary notes were missing. Please try again.'],
  ['missing_sentence_translation', 'The lesson was missing a translation. Please try again.'],
  ['speech_unavailable', 'The speech service is unavailable. Please try again.'],
  ['speech_transport', 'The recording service could not be reached. Please try again.'],
  ['speech_alignment', 'The recording did not match the lesson. Please try again.'],
  ['speech_configuration', 'Speech generation is unavailable.'],
  ['database_unavailable', 'The library is unavailable. Refresh before trying again.'],
])
async function handle(request: Request, env: Env & { PILAR_REVISION?: string }) {
  const url = new URL(request.url)
  const path = url.pathname
  if (!path.startsWith('/api/')) {
    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      isProductionHost(url) &&
      url.origin !== productionOrigin
    )
      return Response.redirect(productionOrigin + path + url.search, 308)
    return env.ASSETS.fetch(request)
  }
  // Liveness only. Never wake the database or disclose binding values for a probe.
  if (request.method === 'GET' && path === '/api/health') {
    const response = json({ ok: true })
    if (env.PILAR_REVISION && /^[a-f0-9]{40}$/.test(env.PILAR_REVISION))
      response.headers.set('X-Pilar-Revision', env.PILAR_REVISION)
    return response
  }
  const webhook = request.method === 'POST' && path === '/api/billing/webhook'
  if (path.startsWith('/api/billing') && !billingOriginAllowed(env, url, webhook))
    throw new ApiError(403, 'Billing is unavailable at this address.')
  if (webhook) return json(await billingWebhook(env, request))
  const user = await authenticate(env, request)
  await requireVerified(env, user)
  if (request.method === 'GET' && path === '/api/billing') {
    const status = await billingStatus(env, user)
    if (!status.checkout) return json(status)
    const market = checkoutMarket(request, env)
    return market === null
      ? json({ ...status, checkout: false, unavailableMarket: true })
      : json({ ...status, billingCountry: market })
  }
  const account = new Account(env, user)
  if (request.method === 'GET' && path === '/api/allowance') {
    const used = await account.manualUsage()
    // Keep lesson requests independent of billing until the free allowance is spent.
    const plan = used >= 5 && billingOriginAllowed(env, url) ? await billingStatus(env, user) : null
    const limit = plan?.status === 'active' ? 10 : 5
    const upgrade = !!plan?.checkout && checkoutMarket(request, env) !== null
    return json({ used, limit, upgrade })
  }
  if (path === '/api/account/deletion') {
    if (request.method === 'GET') return json(await deletion(env, user, 'status'))
    if (request.method === 'DELETE') return json(await deletion(env, user, 'cancel'))
  }
  if (request.method === 'GET' && path === '/api/state') {
    const data = await account.state(url.searchParams.get('ifLessons'), url.searchParams.get('ifCovers'))
    return data ? json(data) : new Response(null, { status: 204 })
  }
  const artwork = path.match(/^\/api\/artwork\/([^/]+)$/)
  if (request.method === 'GET' && artwork)
    return artworkResponse(env, user, await account.lesson(uuid(artwork[1])))
  const audio = path.match(/^\/api\/audio\/([^/]+)\/([^/]+)$/)
  if (request.method === 'GET' && audio) {
    const id = uuid(audio[1])
    const recording = audio[2]
    if (recording !== 'native' && recording !== 'slow' && recording !== 'elevenlabs')
      throw new ApiError(404, 'Audio unavailable.')
    const lesson = await account.lesson(id)
    // An upgrade can be staged in R2 before the lesson's new timings are published.
    if (
      recording === 'elevenlabs' &&
      (lesson.audio?.native?.provider !== 'elevenlabs' || lesson.audio.native.url !== path)
    )
      throw new ApiError(404, 'Audio unavailable.')
    const file = await env.AUDIO.get(audioKey(user, id, recording))
    if (!file) throw new ApiError(404, 'Audio unavailable.')
    return new Response(file.body, {
      headers: {
        'Content-Type': 'audio/wav',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
        Vary: 'Authorization',
      },
    })
  }
  if (request.method === 'DELETE' && path.startsWith('/api/dictionary/')) {
    await account.removeWord(uuid(path.slice('/api/dictionary/'.length)))
    return new Response(null, { status: 204 })
  }
  if (request.method === 'POST') {
    requireInput(
      request.body && /^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? ''),
    )
    const limit = path === '/api/swap' || path === '/api/tracks' ? 100000 : 16000
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false })
    let data
    try {
      let payload = ''
      let bytes = 0
      for await (const chunk of request.body) {
        bytes += chunk.byteLength
        if (bytes > limit * 3) throw new ApiError(413, 'Submission too large.')
        payload += decoder.decode(chunk, { stream: true })
        if (payload.length > limit) throw new ApiError(413, 'Submission too large.')
      }
      // JSON permits escaped NULs and lone surrogates that PostgreSQL cannot persist.
      data = JSON.parse(payload + decoder.decode(), (_key, value: unknown) => {
        if (typeof value === 'string' && (!value.isWellFormed() || value.includes('\0')))
          throw new ApiError(400, 'Remove invalid text characters and try again.')
        return value
      })
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid JSON.')
    }
    if (path === '/api/billing/checkout' || path === '/api/billing/portal') {
      requireInput(data && typeof data === 'object' && !Array.isArray(data))
      const market = path === '/api/billing/checkout' ? checkoutMarket(request, env) : undefined
      if (market === undefined) requireInput(Object.keys(data).length === 0)
      else if (
        !market ||
        Object.keys(data).length !== 1 ||
        !('billingCountry' in data) ||
        data.billingCountry !== market
      )
        throw new ApiError(403, 'Confirm your billing country before continuing to Stripe.')
      return json(
        await (path === '/api/billing/checkout' ? billingCheckout(env, user) : billingPortal(env, user)),
      )
    }
    if (path === '/api/account/deletion') {
      requireInput(data?.confirmation === 'DELETE' && Object.keys(data).length === 1)
      return json(await deletion(env, user, 'request'), 202)
    }
    if (path === '/api/reports') {
      return json(await reportLesson(env, user, uuid(data?.lesson_id), data.reason))
    }
    if (path === '/api/tracks') {
      const track = validateTrack(data?.track)
      const memory = { history: [], saved: [], recent: [] }
      return json(
        { track, lesson: await publish(env, account, track, memory, sourceOptions(track, data)) },
        201,
      )
    }
    if (path === '/api/delivery') {
      requireInput(typeof data?.paused === 'boolean')
      const { track, discarded } = await account.delivery(uuid(data.track_id), data.paused)
      await discardAudio(env, user, discarded)
      return json({ track })
    }
    if (path === '/api/preferences') {
      const trackId = uuid(data?.track_id)
      const { source_preferences, topic_tags } = validatePreferences(data.source_preferences, data.topic_tags)
      const { track, discarded } = await account.preferences(trackId, source_preferences, topic_tags)
      await discardAudio(env, user, discarded)
      return json({ track })
    }
    if (path === '/api/translation') {
      const lesson = await account.lesson(uuid(data?.lesson_id))
      const track = await account.track(lesson.track_id)
      const code = data.language
      requireInput(
        isAvailable(code) && code !== track.target_lang && code !== track.known_langs[0],
        'Choose another translation language.',
      )
      if (needsTranslation(lesson, track.target_lang, code)) {
        await account.reserveTranslation()
        const result = await translateLesson(env.AI, lesson, track, code)
        await account.addTranslation(lesson.id, result)
        return json(result)
      }
      return json({
        sentence_translations: { [code]: lesson.sentence_translations![code] },
        word_translations: { [code]: lesson.word_translations![code] },
        title_translations: { [code]: lesson.title_translations?.[code] },
      })
    }
    if (path === '/api/swap' || path === '/api/extra') {
      const { track, replace, memory } = await account.forSwap(uuid(data?.lesson_id))
      const options = sourceOptions(track, data, replace)
      return json({
        lesson: await publish(env, account, track, memory, { ...options, extra: path === '/api/extra' }),
      })
    }
    requireInput(data?.entry)
    if (path === '/api/history') return json(await record(env, account, data.entry, data.review))
    if (path === '/api/dictionary') return json(await save(account, data.entry))
  }
  throw new ApiError(404, 'Unknown route.')
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch (e) {
      if (e instanceof ApiError || e instanceof SourceError) return json({ error: e.message }, e.status)
      const reason = e instanceof Error && unavailable.has(e.message) ? e.message : 'unknown'
      console.error(JSON.stringify({ event: 'request_failed', reason }))
      return json(
        { error: unavailable.get(reason) ?? 'Pilar could not complete this request. Please try again.' },
        503,
      )
    }
  },
  async scheduled(_event, env) {
    const cleanup = cleanAudio(env).catch(() => {
      console.error(JSON.stringify({ event: 'audio_cleanup_failed' }))
    })
    const delivery = runSchedule(env, async (track) => {
      await requireVerified(env, track.user_id)
      const account = new Account(env, track.user_id)
      const lesson = await publish(env, account, track, await account.lookback(track.id), {}, track.lease)
      console.log(JSON.stringify({ event: 'drum_ready', day: lesson.day }))
    })
    const covers = refreshArchivedCovers(env).catch(() => {
      console.error(JSON.stringify({ event: 'archive_artwork_failed' }))
    })
    await Promise.all([cleanup, delivery, covers])
  },
} satisfies ExportedHandler<Env>

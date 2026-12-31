import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { mockDatabase } from '../neon/tests/mock.mjs'
import worker, { validatePreferences, validateTrack } from './index.ts'
import { calibrate, splitWords } from './curriculum.ts'
import { startsFor } from './speech.ts'
import { formatLessonMarkdown, parseLessonMarkdown } from './markdown.ts'
import { connectors } from '../src/model.ts'
import { generateLocal } from '../local/server.mjs'

const track = {
  id: crypto.randomUUID(),
  target_lang: 'ru',
  known_langs: ['en', 'sr'],
  path_topic: 'History & Archaeology',
  baseline_cefr: 'A2',
  goal_spec: 'Read B1 articles',
  total_goal_days: 60,
  cron_schedule: { time: '21:00', timezone: 'America/Chicago', minutes: 12 },
}

test('track validation keeps the selected variety and rejects unknown or mismatched languages', async () => {
  const spanish = { ...track, target_lang: 'es', language_variant: 'es-MX' }
  assert.equal(validateTrack(spanish).language_variant, 'es-MX')
  assert.equal(validateTrack(track).language_variant, undefined)
  for (const override of [
    { language_variant: 'pt-BR' },
    { language_variant: 'es-XX' },
    { language_variant: null },
    { language_variant: '' },
    { language_variant: ['es-MX'] },
    { target_lang: 'constructor' },
    { known_langs: ['toString'] },
    { known_langs: ['es'] },
    { known_langs: ['en', 'en'] },
  ]) {
    const invalid = { ...spanish, ...override }
    assert.throws(() => validateTrack(invalid), { status: 400 })
    await assert.rejects(generateLocal({ track: invalid, memory: {}, options: {} }), { status: 400 })
  }
})

test('onboarding and lookback adapt to a goal and recent errors', () => {
  assert.equal(validateTrack(track).architectural_order, 'doric')
  assert.deepEqual(validateTrack(track).topic_tags, ['History & Archaeology'])
  assert.throws(() => validatePreferences({ unknown: 'active' }, []))
  assert.throws(() => validatePreferences({ bbc: 'excluded' }, []))
  assert.throws(() => validatePreferences({}, ['Unsupported']))
  assert.deepEqual(validatePreferences({ guardian: 'hidden' }, ['Geography', 'Geography']), {
    source_preferences: { guardian: 'hidden' },
    topic_tags: ['Geography'],
  })
  assert.throws(() =>
    validateTrack({ ...track, cron_schedule: { ...track.cron_schedule, timezone: 'Wrong' } }),
  )
  const baseline = calibrate(track, { recent: [], saved: [], history: [] })
  const final = calibrate(track, {
    recent: [{ day: 59 }],
    history: [{ comprehension_score: 3, missed_grammar: ['case'] }],
    saved: ['new', 'mastered', 'learning', 'new', 'new', 'new'].map((mastery_status, i) => ({
      word_surface: String(i),
      mastery_status,
    })),
  })
  assert.equal(baseline.day, 1)
  assert.equal(final.day, 60)
  assert.equal(final.cefr, 'B1')
  assert.ok(final.words > baseline.words)
  assert.ok(!final.recycle.includes('1'))
  assert.equal(final.recycle.length, 5)
  assert.equal(final.reviewGrammar, 'case')
})

test('a low quiz score changes day two and favors the concrete missed grammar over generic labels', () => {
  const twoDays = { ...track, baseline_cefr: 'A1', total_goal_days: 2, goal_spec: 'Read at A2' }
  const memory = { recent: [{ day: 1 }], history: [], saved: [] }
  const baseline = calibrate(twoDays, memory)
  const adapted = calibrate(twoDays, {
    ...memory,
    history: [
      {
        comprehension_score: 0,
        missed_grammar: ['main idea', 'inference', 'grammar'],
        grammar_review: 'Which word describes the noun?',
      },
    ],
    saved: [
      { word_surface: 'Город', mastery_status: 'learning' },
      { word_surface: 'Улица', mastery_status: 'new' },
      { word_surface: 'Дом', mastery_status: 'mastered' },
    ],
  })
  assert.equal(baseline.cefr, 'A2')
  assert.equal(adapted.cefr, 'A1')
  assert.ok(adapted.words < baseline.words)
  assert.equal(adapted.reviewGrammar, 'Which word describes the noun?')
  assert.deepEqual(adapted.recycle.sort(), ['город', 'улица'])
})

test('repeated words retain distinct cloze positions and speech times', () => {
  const words = splitWords({ paragraphs: [{ text: 'Мир, мир. Что такое мир?' }] })
  assert.equal(words[1].cloze_sentence, 'Мир, ____.')
  assert.equal(words[4].source_sentence, 'Что такое мир?')
  assert.deepEqual(
    startsFor(
      'Мир, мир. Что такое мир?',
      [
        [0, 0],
        [5, 600],
        [10, 1200],
        [20, 2200],
      ],
      3,
    ),
    [0, 0.6, 1.2, 1.7000000000000002, 2.2],
  )
})

test('authenticated sources, audio, swaps, preference conflicts and cron with simulated upstream services', async (t) => {
  const user = crypto.randomUUID()
  const { db, DATABASE_URL } = await mockDatabase(t, user)
  const issuer = 'https://auth.example.invalid'
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { extractable: true })
  const signingKey = { ...(await exportJWK(publicKey)), alg: 'EdDSA', kid: 'test' }
  const sign = (subject) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'EdDSA', kid: 'test' })
      .setSubject(subject)
      .setIssuer(issuer)
      .setAudience(issuer)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(privateKey)
  const token = await sign(user)
  const sounds = new Map()
  const cover = await readFile('public/heroes/history.webp')
  const sample = 'Это старый город. Здесь есть большой красивый храм.'
  const draft = {
    title: 'Город',
    translation: 'A city',
    paragraphs: sample.split('. ').map((s, i) => ({
      text: s + (i === 0 ? '.' : ''),
      translation: 'A city',
      phonetic: 'Eto',
    })),
    bridges: Array(2).fill({ title: 'Case', body: 'Example' }),
    questions: [
      {
        question: 'Какой город?',
        options: ['новый', 'старый', 'маленький'],
        answer: 1,
        concept: 'description',
        explanation: 'The city is old.',
      },
      {
        question: 'Что есть в городе?',
        options: ['театр', 'храм', 'школа'],
        answer: 1,
        concept: 'place',
        explanation: 'There is a temple.',
      },
      {
        question: 'Какое слово описывает храм?',
        options: ['есть', 'красивый', 'здесь'],
        answer: 1,
        concept: 'adjective',
        explanation: 'It describes the temple.',
      },
    ],
    prompt: 'Write two sentences.',
    shadow: 'Это старый город.',
  }
  const articles = []
  const plans = []
  let stale = false
  const env = {
    DATABASE_URL,
    NEON_AUTH_URL: issuer + '/neondb/auth',
    SPEECH_URL: 'https://speech.example.invalid/',
    SPEECH_SECRET: 'test-secret',
    IMAGES: { info: async () => ({ format: 'image/webp', width: 1024, height: 448 }) },
    AI: {
      run: async (model, options) => {
        if (model === '@cf/black-forest-labs/flux-2-klein-4b') return { image: cover.toString('base64') }
        if (options.messages[0].content.startsWith('Review the finished'))
          return { choices: [{ message: { content: 'PASS' } }] }
        if (Array.isArray(options.messages[1].content))
          return { choices: [{ message: { content: 'SKIP | A large old temple in an ancient city' } }] }
        assert.ok(!Object.hasOwn(options, 'response_format'))
        const data = JSON.parse(options.messages[1].content)
        if (data.sourceText)
          return 'P1 | Это старый город.\nP2 | Здесь есть большой красивый храм.\nQ1 | B\nQ2 | B\nQ3 | B'
        if (data.article) {
          articles.push(data.article)
          plans.push(data.plan)
        }
        const output = data.tokens
          ? [
              '===KEY_GLOSSARY===',
              ...data.tokens.map(([id, w]) => [id, w, w, 'literal', 'meaning', 'noun'].join(' | ')),
              '===SENTENCE_TRANSLATIONS===',
              ...data.sentences.map(([id]) => [id, data.language + ' sentence'].join(' | ')),
            ].join('\n')
          : formatLessonMarkdown(draft)
        return { choices: [{ message: { content: output } }] }
      },
    },
    AUDIO: {
      put: (id, file) => sounds.set(id, file),
      get: (id) =>
        sounds.has(id) ? { body: sounds.get(id), httpMetadata: { contentType: 'image/webp' } } : null,
      delete: (ids) => ids.forEach((id) => sounds.delete(id)),
    },
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname
    if (String(url) === env.NEON_AUTH_URL + '/.well-known/jwks.json')
      return Response.json({ keys: [signingKey] })
    if (path.startsWith('/rss/')) {
      const link = new URL('/history/story-' + articles.length, url)
      return new Response(
        '<rss><channel><item><link>' +
          link.href +
          '</link><title>The temple</title><description>' +
          sample.repeat(5) +
          '</description></item></channel></rss>',
        { headers: { 'content-type': 'application/rss+xml' } },
      )
    }
    if (path.startsWith('/history/'))
      return new Response(
        '<html><head><title>The temple</title></head><body><nav>Irrelevant menu</nav><article><p>' +
          sample.repeat(5) +
          '</p></article></body></html>',
        { headers: { 'content-type': 'text/html' } },
      )
    if (String(url) === env.SPEECH_URL) {
      assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + env.SPEECH_SECRET)
      // Simulate a learner hiding this source after generation starts, before commit.
      if (stale) {
        await db.query(
          `update pilar.tracks set source_preferences = source_preferences || '{"custom":"hidden"}'::jsonb where id = $1`,
          [track.id],
        )
      }
      return new Response('wav', { headers: { 'X-Word-Marks': '[[0,0]]', 'X-Duration': '5' } })
    }
    throw new Error('Unexpected fetch ' + url)
  })
  const api = (path, data, credential = token) =>
    worker.fetch(
      new Request('https://app.invalid/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + credential, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
      env,
    )
  assert.equal((await worker.fetch(new Request('https://app.invalid/api/state'), env)).status, 401)
  await db.query('update neon_auth."user" set "emailVerified"=false where id=$1', [user])
  assert.equal((await api('state')).status, 403)
  assert.equal((await api('tracks', { track })).status, 403)
  await db.query('update neon_auth."user" set "emailVerified"=true where id=$1', [user])
  assert.equal((await api('account/deletion', {})).status, 400)
  assert.equal(
    (await api('account/deletion', { confirmation: 'DELETE', user_id: crypto.randomUUID() })).status,
    400,
  )
  assert.equal((await api('account/deletion', { confirmation: 'DELETE' })).status, 202)
  assert.deepEqual(await (await api('account/deletion')).json(), { pending: true })
  const cancel = await worker.fetch(
    new Request('https://app.invalid/api/account/deletion', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token },
    }),
    env,
  )
  assert.deepEqual(await cancel.json(), { pending: false })
  for (const custom of [
    { url: 'https:example.org' },
    { url: 'file:///document' },
    { url: 'https://example.org', text: sample },
    { text: sample + '\0' },
    { text: sample + '\ud800' },
    { text: 'Too short.' },
    { text: 'y'.repeat(50001) },
  ]) {
    assert.equal((await api('tracks', { track, custom })).status, 400)
  }
  assert.equal((await api('tracks', { track, custom: { text: 'x'.repeat(100001) } })).status, 413)
  const muted = Object.fromEntries(connectors.map(({ id }) => [id, 'hidden']))
  assert.equal((await api('tracks', { track: { ...track, source_preferences: muted } })).status, 409)
  assert.equal(articles.length, 0)
  assert.equal((await api('tracks', { track, connector_id: 'smithsonian' })).status, 201)
  const library = async () => {
    const response = await api('state')
    assert.equal(response.status, 200)
    return response.json()
  }
  const currentLesson = async () =>
    (await library()).lessons.filter((l) => !l.superseded).sort((a, b) => b.day - a.day)[0]
  let edition = await currentLesson()
  const original = edition.id
  assert.equal((await api('reports', { lesson_id: crypto.randomUUID(), reason: 'quiz' })).status, 404)
  assert.equal((await api('reports', { lesson_id: original, reason: 'unstructured text' })).status, 400)
  assert.equal((await api('reports', { lesson_id: original, reason: 'accuracy' })).status, 200)
  assert.equal((await api('reports', { lesson_id: original, reason: 'quiz' })).status, 200)
  assert.deepEqual((await db.query('select reason from pilar.lesson_reports')).rows, [{ reason: 'quiz' }])
  assert.equal(edition.connector_id, 'smithsonian')
  assert.equal(new URL(edition.source_url).hostname, 'www.smithsonianmag.com')
  assert.equal(edition.sentence_translations.en['Это старый город.'], 'en sentence')
  assert.equal(edition.sentence_translations.sr['Это старый город.'], 'sr sentence')
  const translation = { language: 'fr', lesson_id: original }
  assert.equal((await api('translation', { ...translation, language: 'ru' })).status, 400)
  assert.equal((await api('translation', { ...translation, language: 'bad' })).status, 400)
  assert.equal((await api('translation', { ...translation, lesson_id: crypto.randomUUID() })).status, 404)
  assert.equal((await api('translation', translation)).status, 200)
  assert.equal((await api('translation', translation)).status, 200)
  const translated = await currentLesson()
  assert.equal(translated.title_translations.fr, 'fr sentence')
  assert.equal(translated.sentence_translations.fr['Это старый город.'], 'fr sentence')
  assert.deepEqual(translated.word_translations.sr, edition.word_translations.sr)
  assert.equal(translated.word_translations.fr.length, edition.words.length)
  assert.equal((await db.query('select attempts from pilar.translation_usage')).rows[0].attempts, 1)
  await db.exec('update pilar.translation_usage set attempts=20')
  assert.equal((await api('translation', { ...translation, language: 'de' })).status, 429)
  assert.deepEqual(await (await api('allowance')).json(), { used: 1, limit: 5, upgrade: false })
  assert.equal(sounds.size, 3)
  assert.equal(edition.artwork, 'subject')
  const picture = await api('artwork/' + original)
  assert.equal(picture.headers.get('Content-Type'), 'image/webp')
  assert.equal(picture.headers.get('Vary'), 'Authorization')
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), cover)
  assert.equal(edition.audio.native.starts.length, 8)
  assert.equal(await (await api('audio/' + edition.id + '/slow')).text(), 'wav')
  await api('dictionary', {
    entry: { ...edition.words[1], lesson_id: edition.id, id: crypto.randomUUID(), mastery_status: 'new' },
  })
  const [entry] = (await library()).dictionary
  assert.equal(entry.lesson_id, original)
  assert.equal(entry.word_surface, 'старый')
  await api('history', {
    entry: {
      lesson_id: edition.id,
      answers: [1, 1, 0],
      comprehension_score: 3,
      writing: 'Город.',
      shadowed: true,
    },
  })
  const [score] = (await library()).history
  assert.equal(score.comprehension_score, 2)
  assert.deepEqual(score.missed_grammar, ['adjective'])
  assert.equal(score.review, undefined)
  const grading = {
    review: true,
    entry: { ...score, comprehension_score: 3, review: { reading: 'Forged' } },
  }
  const generator = env.AI
  const reviews = []
  env.AI = {
    async run(_, { messages }) {
      reviews.push(messages)
      return 'READING | 2 | Review the adjective красивый.\nWRITING | 1 | 1 | 2 | Try a full sentence.\nREVISION | Это город.'
    },
  }
  assert.equal((await api('history', { ...grading, entry: { ...score, answers: [] } })).status, 400)
  assert.equal(
    (await api('history', { ...grading, entry: { ...score, lesson_id: crypto.randomUUID() } })).status,
    404,
  )
  const graded = await (await api('history', grading)).json()
  assert.equal(graded.entry.comprehension_score, 2)
  assert.equal(graded.entry.review.reading, 'Review the adjective красивый.')
  assert.equal(graded.entry.review.writing.task, 1)
  assert.deepEqual((await library()).history, [graded.entry])
  await db.exec('update pilar.practice_usage set attempts = 20')
  const capped = await (await api('history', grading)).json()
  assert.deepEqual(capped.entry.review, { issue: 'limit' })
  assert.equal(capped.entry.writing, score.writing)
  assert.equal(reviews.length, 1)
  await db.exec('update pilar.practice_usage set utc_day = utc_day - 1')
  env.AI = { run: async () => 'Malformed' }
  const unavailable = await (await api('history', grading)).json()
  assert.deepEqual(unavailable.entry.review, { issue: 'unavailable' })
  assert.deepEqual((await library()).history, [unavailable.entry])
  const skipped = await (await api('history', { ...grading, review: false })).json()
  assert.equal(skipped.entry.review, undefined)
  assert.equal((await library()).history[0].review, undefined)
  env.AI = generator
  const source_preferences = Object.fromEntries(
    connectors.map((c) => [
      c.id,
      c.id === 'sciencedaily' ? 'prioritized' : c.id === 'custom' ? 'active' : 'hidden',
    ]),
  )
  const changes = { track_id: track.id, source_preferences, topic_tags: ['History & Archaeology'] }
  assert.equal((await api('preferences', { ...changes, topic_tags: ['fake'] })).status, 400)
  assert.equal((await api('preferences', changes)).status, 200)
  assert.equal((await library()).tracks[0].source_preferences.smithsonian, 'hidden')
  assert.equal((await api('swap', { lesson_id: original, connector_id: 'smithsonian' })).status, 409)
  assert.equal((await api('swap', { lesson_id: original, connector_id: 'not-a-connector' })).status, 400)
  assert.equal((await api('swap', { lesson_id: original })).status, 200)
  edition = await currentLesson()
  assert.equal(edition.connector_id, 'sciencedaily')
  assert.equal(new URL(edition.source_url).hostname, 'www.sciencedaily.com')
  assert.equal((await api('swap', { lesson_id: original })).status, 409)
  // Mock generations finish in milliseconds. Exercise the short burst limit, then age the window.
  const advanceWindow = () =>
    db.exec(`update pilar.generation_usage
      set previous_attempt = previous_attempt - interval '20 seconds',
          last_attempt = last_attempt - interval '20 seconds'`)
  const throttled = await api('swap', { lesson_id: edition.id, custom: { text: sample } })
  assert.equal(throttled.status, 429)
  assert.match((await throttled.json()).error, /15 seconds/)
  await advanceWindow()
  assert.equal((await api('swap', { lesson_id: edition.id, custom: { text: sample } })).status, 200)
  edition = await currentLesson()
  assert.equal(edition.source_url, '')
  assert.equal(edition.connector_id, 'custom')
  assert.equal(articles.at(-1).rawText, sample)
  // Simulate the Workers runtime with entirely mocked fetch, including custom public pages.
  const originalGlobal = Object.getOwnPropertyDescriptor(globalThis, 'HTMLRewriter')
  if (!originalGlobal) {
    Object.defineProperty(globalThis, 'HTMLRewriter', { configurable: true, value: class {} })
    t.after(() => delete globalThis.HTMLRewriter)
  }
  const url = 'https://example.org/history/temple'
  assert.equal((await api('swap', { lesson_id: edition.id, custom: { url } })).status, 200)
  edition = await currentLesson()
  assert.equal(edition.source_url, url)
  assert.ok(!articles.at(-1).rawText.includes('Irrelevant menu'))
  assert.equal(edition.day, 1)
  const count = sounds.size
  stale = true
  await advanceWindow()
  assert.equal((await api('swap', { lesson_id: edition.id, custom: { text: sample } })).status, 409)
  stale = false
  assert.equal(sounds.size, count)
  const earlier = edition.id
  assert.equal((await api('preferences', changes)).status, 200)
  const articleCount = articles.length
  const exhausted = await api('swap', { lesson_id: earlier })
  assert.equal(exhausted.status, 429)
  assert.deepEqual(await (await api('allowance')).json(), { used: 5, limit: 5, upgrade: false })
  assert.equal((await api('extra', { lesson_id: earlier, custom: { text: sample } })).status, 429)
  assert.match((await exhausted.json()).error, /00:00 UTC/)
  assert.equal(articles.length, articleCount)
  assert.equal(sounds.size, count)
  await db.query('update pilar.lessons set date = date - 1 where track_id = $1', [track.id])
  await db.query("update pilar.tracks set next_delivery = now() - interval '1 second' where id = $1", [
    track.id,
  ])
  await worker.scheduled({}, env)
  assert.equal(plans.at(-1).day, 2)
  assert.deepEqual(plans.at(-1).recycle, ['старый'])
  assert.equal(plans.at(-1).reviewGrammar, 'Какое слово описывает храм? It describes the temple.')
  assert.equal(JSON.stringify(plans.at(-1)).includes('Город.'), false)
  edition = await currentLesson()
  assert.equal(edition.day, 2)
  assert.equal(edition.connector_id, 'sciencedaily')
  assert.equal((await api('swap', { lesson_id: earlier })).status, 409)
  assert.equal(await (await api('audio/' + original + '/native')).text(), 'wav')
  const archive = await (await api('state')).json()
  assert.deepEqual(archive.tracks[0].source_preferences, source_preferences)
  assert.equal(archive.lessons.filter((l) => !l.superseded).length, 2)
  assert.equal(archive.history[0].lesson_id, original)
  assert.equal(archive.dictionary[0].lesson_id, original)
  for (const lesson of archive.lessons) {
    const parsed = parseLessonMarkdown(formatLessonMarkdown(lesson))
    assert.equal(parsed.connector_id, lesson.connector_id)
    assert.equal(parsed.source_url, lesson.source_url)
    assert.equal(parsed.questions.length, 3)
    assert.equal(parsed.words.length, lesson.audio.native.starts.length)
  }

  // A paused drum loses both private recordings and its cover.
  await db.exec(`
    update pilar.lessons set date = date - 7;
    update pilar.tracks set next_delivery = now() + interval '15 minutes';
  `)
  const released = new Set(sounds.keys())
  await worker.scheduled({}, env)
  assert.equal(sounds.size, released.size + 3)
  assert.equal((await currentLesson()).day, 2)
  const delivery = (paused) => api('delivery', { track_id: track.id, paused })
  assert.equal((await delivery('true')).status, 400)
  assert.equal((await api('delivery', { track_id: crypto.randomUUID(), paused: true })).status, 404)
  const paused = await delivery(true)
  assert.equal(paused.status, 200)
  assert.deepEqual(await paused.json(), { track: { ...archive.tracks[0], paused: true } })
  assert.equal((await library()).tracks[0].paused, true)
  assert.deepEqual(new Set(sounds.keys()), released)
  await worker.scheduled({}, env)
  assert.deepEqual(new Set(sounds.keys()), released)
  assert.equal((await delivery(false)).status, 200)
  assert.equal((await library()).tracks[0].paused, false)

  await db.exec(
    'update pilar.generation_usage set utc_day = utc_day - 1, previous_attempt = null, last_attempt = null',
  )
  const scheduledAt = async () =>
    (await db.query('select next_delivery from pilar.tracks')).rows[0].next_delivery
  const beforeExtra = await scheduledAt()
  const extra = await api('extra', { lesson_id: edition.id, custom: { text: sample } })
  assert.equal(extra.status, 200)
  const bonus = (await extra.json()).lesson
  assert.equal(bonus.day, edition.day)
  assert.equal(bonus.extra, true)
  assert.equal((await currentLesson()).id, edition.id)
  assert.deepEqual(await scheduledAt(), beforeExtra)
  assert.deepEqual(
    (await library()).lessons.find((l) => l.id === bonus.id),
    bonus,
  )
  assert.equal((await api('swap', { lesson_id: bonus.id })).status, 409)
  assert.deepEqual(await (await api('allowance')).json(), { used: 1, limit: 5, upgrade: false })

  // An existing lesson switches to its staged recording only when its new metadata is released.
  const upgrade = 'audio/' + edition.id + '/elevenlabs'
  const key = user + '/' + edition.id + '/elevenlabs.wav'
  sounds.set(key, 'new wav')
  assert.equal((await api(upgrade)).status, 404)
  const setNarration = async (url) => {
    const native = { ...edition.audio.native, url, provider: 'elevenlabs' }
    const audio = { native, slow: { ...native, playbackRate: 0.75 } }
    await db.query("update pilar.lessons set content = jsonb_set(content, '{audio}', $1) where id = $2", [
      audio,
      edition.id,
    ])
  }
  await setNarration(edition.audio.native.url)
  assert.equal((await api(upgrade)).status, 404)
  await setNarration('/api/' + upgrade)
  const other = crypto.randomUUID()
  await db.query('insert into neon_auth."user" values ($1)', [other])
  assert.equal((await api('artwork/' + original, undefined, await sign(other))).status, 404)
  assert.equal((await api(upgrade, undefined, await sign(other))).status, 404)
  assert.equal((await worker.fetch(new Request('https://app.invalid/api/' + upgrade), env)).status, 401)
  const playback = await api(upgrade)
  assert.equal(playback.headers.get('Vary'), 'Authorization')
  assert.equal(await playback.text(), 'new wav')
  for (const speed of ['native', 'slow'])
    assert.equal(await (await api('audio/' + edition.id + '/' + speed)).text(), 'wav')
  await db.query("update pilar.lessons set available_at = now() + interval '1 day' where id = $1", [
    edition.id,
  ])
  assert.equal((await api(upgrade)).status, 404)
  assert.equal((await api('artwork/' + edition.id)).status, 404)
  await db.query('delete from neon_auth."user" where id=$1', [user])
  assert.equal((await api('state')).status, 403)
  assert.deepEqual((await db.query('select * from pilar.lesson_reports')).rows, [])
  assert.deepEqual((await db.query('select user_id from pilar.audio_cleanup')).rows, [{ user_id: user }])
})

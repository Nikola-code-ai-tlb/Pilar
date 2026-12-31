import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Account, ApiError, claim } from '../../worker/database.ts'
import { mockDatabase } from './mock.mjs'

test('publication, swaps, preference races, scheduling and private schema grants', async (t) => {
  const { db } = await mockDatabase(t)
  await db.exec(await readFile(new URL('./connectors.sql', import.meta.url), 'utf8'))
})

const track = {
  id: crypto.randomUUID(),
  paused: false,
  target_lang: 'ru',
  baseline_cefr: 'A1',
  known_langs: ['en'],
  path_topic: 'World News',
  topic_tags: ['World News'],
  source_preferences: { bbc: 'prioritized' },
  goal_spec: 'Read one article a day',
  total_goal_days: 7,
  architectural_order: 'doric',
  cron_schedule: { time: '08:00', timezone: 'UTC', minutes: 10 },
}
const edition = {
  id: crypto.randomUUID(),
  track_id: track.id,
  day: 1,
  title: 'News',
  cefr: 'A1',
  connector_id: 'bbc',
  connector_source: 'BBC News',
  source_topic: 'World News',
  source_title: 'Cities',
  source_url: 'https://example.org/cities',
  sentence_translations: { en: { Город: 'City' } },
}
const entry = {
  id: crypto.randomUUID(),
  lesson_id: edition.id,
  connector_source: edition.connector_source,
  mastery_status: 'new',
  word_surface: 'город',
  lemma: 'город',
  literal_translation: 'city',
  contextual_translation: 'city',
  morphology_note: 'noun',
  source_sentence: 'Это город.',
  cloze_sentence: 'Это ____.',
}
const result = {
  lesson_id: edition.id,
  comprehension_score: 2,
  answers: [0, 2, 1],
  missed_grammar: ['Noun case, singular'],
  shadowed: true,
  completed_at: new Date().toISOString(),
  writing: "It's a city. '); drop schema pilar cascade; --",
}

const errorWith = (status, message) => (error) =>
  error instanceof ApiError && error.status === status && error.message === message

test('track varieties and dictionary readings survive reload, changes and scheduled claims', async (t) => {
  const env = await mockDatabase(t)
  const account = new Account(env, env.user)
  const course = { ...track, target_lang: 'es', language_variant: 'es-MX' }
  const lesson = await account.publish(edition, course)
  const withReading = { ...entry, reading: 'го́род' }
  await account.saveWord(lesson, withReading)
  await account.saveWord(lesson, { ...withReading, mastery_status: 'learning' })
  const state = await account.state(null)
  assert.deepEqual(state.tracks, [course])
  assert.deepEqual(state.dictionary, [{ ...withReading, mastery_status: 'learning' }])
  assert.deepEqual((await account.forSwap(lesson.id)).track, course)
  assert.equal((await account.delivery(course.id, true)).track.language_variant, 'es-MX')
  await account.delivery(course.id, false)
  await env.db.exec("update pilar.tracks set next_delivery = now() + interval '5 minutes'")
  assert.equal((await claim(env)).language_variant, 'es-MX')
})

test('parameterized Neon HTTP preserves tenant boundaries across identical keys and deletes', async (t) => {
  const env = await mockDatabase(t)
  const { db, user } = env
  const other = crypto.randomUUID()
  await db.query('insert into neon_auth."user"(id) values ($1)', [other])
  const a = new Account(env, user)
  const b = new Account(env, other)
  const lesson = await a.publish(edition, track)
  assert.match(lesson.date, /^\d{4}-\d\d-\d\d$/)
  assert.deepEqual(await a.lesson(edition.id), { ...lesson, superseded: false })
  await assert.rejects(
    a.publish(edition, track),
    errorWith(409, 'This record already exists. Refresh your library.'),
  )
  await a.saveWord(lesson, entry)
  await a.saveResult(lesson, result)
  assert.equal(await a.state('1'), null)
  assert.equal(await b.state('0'), null)
  await assert.rejects(b.lesson(lesson.id), errorWith(404, 'Lesson unavailable.'))
  await assert.rejects(b.preferences(track.id, {}, []), errorWith(404, 'Track unavailable.'))
  await assert.rejects(b.delivery(track.id, true), errorWith(404, 'Track unavailable.'))
  await assert.rejects(
    b.saveWord(lesson, entry),
    errorWith(409, 'This record is unavailable. Refresh your library.'),
  )
  assert.deepEqual(await b.lookback(track.id), { history: [], recent: [], saved: [] })

  const second = await b.publish({ ...edition, title: 'Other edition' }, track)
  await b.saveWord(second, entry)
  await b.saveWord(second, { ...entry, mastery_status: 'mastered' })
  await b.saveResult(second, result)
  await b.saveResult(second, { ...result, writing: 'Other response' })
  const state = await b.state('0')
  assert.equal(state.history.length, 1)
  assert.equal(state.history[0].writing, 'Other response')
  assert.equal(state.dictionary[0].mastery_status, 'mastered')
  assert.deepEqual((await b.lookback(track.id)).saved, [])
  await b.removeWord(entry.id)
  assert.deepEqual((await b.state(null)).dictionary, [])
  assert.deepEqual(await a.state(null), {
    tracks: [track],
    lessons: [{ ...lesson, superseded: false }],
    dictionary: [entry],
    history: [result],
  })
  await db.query('delete from neon_auth."user" where id = $1', [user])
  assert.deepEqual(await a.state(null), { tracks: [], lessons: [], dictionary: [], history: [] })
  assert.equal((await b.lesson(lesson.id)).title, 'Other edition')
})

test('text-backed managed IDs, claim leases and unreleased lessons', async (t) => {
  const env = await mockDatabase(t, crypto.randomUUID(), true)
  const account = new Account(env, env.user)
  await account.publish(edition, track)
  await env.db.exec(`
    update pilar.lessons set date = date - 1;
    update pilar.tracks set next_delivery = now() + interval '15 minutes';
  `)
  const { lease, ...claimed } = await claim(env)
  assert.deepEqual(claimed, { ...track, user_id: env.user })
  assert.equal(await claim(env), undefined)
  const next = { ...edition, id: crypto.randomUUID(), day: 2 }
  await account.publish(next, undefined, undefined, lease)
  assert.equal(await account.state('1'), null)
  await assert.rejects(account.lesson(next.id), errorWith(404, 'Lesson unavailable.'))
  assert.equal((await account.forSwap(edition.id)).memory.recent.length, 1)
  assert.deepEqual((await account.preferences(track.id, { bbc: 'hidden' }, [])).discarded, [next.id])
  await assert.rejects(account.publish(next), errorWith(409, 'Source unavailable. Please choose another.'))
})

test('pauses invalidate leases and unreleased editions, then resume without duplicates or catch-up', async (t) => {
  const env = await mockDatabase(t)
  const { db, user } = env
  const account = new Account(env, user)
  const course = { ...track, total_goal_days: 2 }
  const lesson = await account.publish(edition, course)
  await account.saveWord(lesson, entry)
  await account.saveResult(lesson, result)
  const original = await account.state(null)
  const next = { ...edition, id: crypto.randomUUID(), day: 2 }
  const pause = () => account.delivery(track.id, true)
  const resume = () => account.delivery(track.id, false)
  const [schedule] = (await db.query('select next_delivery from pilar.tracks')).rows

  // A pause followed by a resume must invalidate even a successful in-flight job.
  await db.exec("update pilar.tracks set next_delivery = now() + interval '5 minutes'")
  const { lease } = await claim(env)
  const paused = { ...course, paused: true }
  assert.deepEqual(await pause(), { track: paused, discarded: [] })
  assert.equal(await claim(env), undefined)
  await assert.rejects(account.publish(next), { status: 409 })
  assert.deepEqual(await resume(), { track: course, discarded: [] })
  await assert.rejects(account.publish(next, undefined, undefined, lease), { status: 409 })
  assert.deepEqual((await db.query('select next_delivery from pilar.tracks')).rows, [schedule])

  // If publication already won, remove only the future final day and keep all learning data.
  await account.publish(next)
  assert.deepEqual(await pause(), { track: paused, discarded: [next.id] })
  assert.deepEqual(await pause(), { track: paused, discarded: [] })
  assert.deepEqual(await account.state(null), { ...original, tracks: [paused] })
  await account.preferences(track.id, {}, [])
  assert.equal((await account.state(null)).tracks[0].paused, true)

  await db.exec('update pilar.lessons set date = date - 10')
  await resume()
  await resume()
  const [slot] = (
    await db.query(`
    select next_delivery > now() and next_delivery <= now() + interval '1 day'
      and (next_delivery at time zone 'UTC')::time = '08:00'::time as valid from pilar.tracks`)
  ).rows
  assert.ok(slot.valid)
  await db.exec("update pilar.tracks set next_delivery = now() - interval '5 seconds'")
  await account.publish(next)
  await assert.rejects(pause(), errorWith(409, 'This track is complete.'))
  assert.equal((await account.state(null)).lessons.length, 2)
  assert.equal(await claim(env), undefined)
})

test('an overdue failed job yields to the next due learner before retrying', async (t) => {
  const env = await mockDatabase(t)
  const account = new Account(env, env.user)
  await account.publish(edition, track)
  const second = { ...track, id: crypto.randomUUID() }
  await env.db.exec("update pilar.tracks set next_delivery = now() - interval '1 day'")
  assert.equal((await claim(env)).id, track.id)
  const [row] = (
    await env.db.query("select leased_until > now() + interval '15 minutes' as backoff from pilar.tracks")
  ).rows
  assert.ok(row.backoff)
  await env.db.exec("update pilar.tracks set leased_until = now() - interval '1 minute'")
  await account.publish({ ...edition, track_id: second.id, id: crypto.randomUUID() }, second)
  await env.db.query("update pilar.tracks set next_delivery = now() - interval '5 minutes' where id = $1", [
    second.id,
  ])
  assert.equal((await claim(env)).id, second.id)
  assert.equal((await claim(env)).id, track.id)
})

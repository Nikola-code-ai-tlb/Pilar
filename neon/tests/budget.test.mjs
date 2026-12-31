import assert from 'node:assert/strict'
import test from 'node:test'
import { Account, ApiError, claim } from '../../worker/database.ts'
import { validateTrack } from '../../worker/index.ts'
import { mockDatabase } from './mock.mjs'

const track = {
  id: crypto.randomUUID(),
  target_lang: 'ru',
  baseline_cefr: 'A1',
  known_langs: ['en', 'de', 'es'],
  path_topic: 'World News',
  goal_spec: 'Read the news',
  total_goal_days: 2,
  architectural_order: 'doric',
  cron_schedule: { time: '08:00', timezone: 'UTC', minutes: 10 },
}
const lesson = (track_id, day) => ({
  id: crypto.randomUUID(),
  track_id,
  day,
  cefr: 'A1',
  connector_id: 'bbc',
  connector_source: 'BBC News',
  source_title: 'Cities',
  source_url: 'https://example.org/cities',
})
const status = (code) => (error) => error instanceof ApiError && error.status === code
// Simulate time between completed generations without sleeping in the test suite.
const advanceWindow = (db) =>
  db.exec(`update pilar.generation_usage
    set previous_attempt = previous_attempt - interval '20 seconds',
        last_attempt = last_attempt - interval '20 seconds'`)

test('new cloud tracks can request annotations for at most three known languages', () => {
  assert.deepEqual(validateTrack(track).known_langs, track.known_langs)
  assert.throws(() => validateTrack({ ...track, known_langs: [...track.known_langs, 'fr'] }), status(400))
})

test('starts and swaps share a daily allowance scoped to the account and UTC date', async (t) => {
  const env = await mockDatabase(t, 'learner', true)
  const { db, user } = env
  const account = new Account(env, user)
  await db.exec(`set time zone 'Pacific/Kiritimati'; insert into neon_auth."user" values ('another')`)
  for (let i = 0; i < 2; i++) {
    await account.reserveGeneration(false)
    await account.reserveGeneration(true)
    await advanceWindow(db)
  }
  const attempts = await Promise.allSettled(
    Array.from({ length: 4 }, (_, i) => account.reserveGeneration(i % 2 === 0)),
  )
  const rejected = attempts.filter((result) => result.status === 'rejected')
  assert.equal(rejected.length, 3)
  for (const failure of rejected) {
    assert.ok(status(429)(failure.reason))
    assert.match(failure.reason.message, /00:00 UTC/)
  }
  const other = new Account(env, 'another')
  await other.reserveGeneration(true)
  const usage = async () =>
    (
      await db.query(
        `select attempts, utc_day = (now() at time zone 'UTC')::date as today
                     from pilar.generation_usage where user_id = $1`,
        [user],
      )
    ).rows
  assert.deepEqual(await usage(), [{ attempts: 5, today: true }])
  assert.equal(
    (await db.query("select attempts from pilar.generation_budget where kind = 'manual'")).rows[0].attempts,
    6,
  )
  await db.query('update pilar.generation_usage set utc_day = utc_day - 1 where user_id = $1', [user])
  await account.reserveGeneration(false)
  assert.deepEqual(await usage(), [{ attempts: 1, today: true }])
  await db.query('delete from neon_auth."user" where id = $1', [user])
  assert.deepEqual(await usage(), [])
})

test('Plus uses the same counters, throttle and UTC day with a hard cap of ten', async (t) => {
  const env = await mockDatabase(t)
  const { db, user } = env
  const account = new Account(env, user)
  let checks = 0
  const verify = async (bindings, owner) => {
    assert.equal(bindings, env)
    assert.equal(owner, user)
    checks++
    return { status: 'active', periodEnd: new Date(Date.now() + 86400000).toISOString() }
  }
  const request = (start = false) => account.reserveGeneration(start, verify)
  const usage = async () =>
    (
      await db.query(`select attempts as manual,
      (select attempts from pilar.generation_budget where kind = 'manual') as shared,
      (select attempts from pilar.generation_budget where kind = 'scheduled') as scheduled
      from pilar.generation_usage`)
    ).rows[0]
  for (let i = 0; i < 5; i++) {
    await request(i % 2 === 0)
    await advanceWindow(db)
  }
  assert.equal(checks, 0)
  await assert.rejects(db.query('select pilar.reserve_generation($1,false)', [user]), { code: 'PT429' })
  // The database rechecks expiry at reservation, even if the Worker saw an active subscription.
  await assert.rejects(
    db.query("select pilar.try_reserve_generation($1,false,now() - interval '1 second')", [user]),
    { code: 'PT429' },
  )
  await db.exec("update pilar.generation_budget set daily_limit = 5 where kind = 'manual'")
  await assert.rejects(request(), /manual lessons/)
  assert.deepEqual(await usage(), { manual: 5, shared: 5, scheduled: 0 })
  await db.exec("update pilar.generation_budget set daily_limit = 100 where kind = 'manual'")
  await request()
  await request(true)
  const beforeBurst = checks
  await assert.rejects(request(), /15 seconds/)
  assert.equal(checks, beforeBurst)
  assert.deepEqual(await usage(), { manual: 7, shared: 7, scheduled: 0 })
  await advanceWindow(db)
  await request()
  await request(true)
  await advanceWindow(db)
  const race = await Promise.allSettled([request(), request(true), request(), request(true)])
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
  for (const r of race) if (r.status === 'rejected') assert.ok(status(429)(r.reason))
  const atTen = checks
  await assert.rejects(request(), /00:00 UTC/)
  assert.equal(checks, atTen)
  assert.deepEqual(await usage(), { manual: 10, shared: 10, scheduled: 0 })
  await advanceWindow(db)
  await db.exec('update pilar.generation_usage set utc_day = utc_day - 1')
  await request()
  assert.equal(checks, atTen)
  assert.deepEqual(await usage(), { manual: 1, shared: 11, scheduled: 0 })
})

test('track capacity is checked at reservation, publication and resume until the final release', async (t) => {
  const env = await mockDatabase(t)
  const account = new Account(env, env.user)
  const start = (id, days = 2) => account.publish(lesson(id, 1), { ...track, id, total_goal_days: days })
  const [first, second, third] = Array.from({ length: 3 }, () => crypto.randomUUID())
  await account.reserveGeneration(true)
  await start(first)
  await advanceWindow(env.db)
  // Two tabs saw the same open slot. Only one can finish publishing.
  await account.reserveGeneration(true)
  await account.reserveGeneration(true)
  await start(second)
  await assert.rejects(start(third), status(409))
  await assert.rejects(account.reserveGeneration(true), status(409))
  await advanceWindow(env.db)
  await account.reserveGeneration(false)
  await start(crypto.randomUUID(), 1)
  await account.delivery(first, true)
  await account.reserveGeneration(true)
  await start(third)
  await assert.rejects(account.reserveGeneration(false), status(429))
  const pending = await account.publish(lesson(second, 2))
  await assert.rejects(account.delivery(first, false), status(409))
  await env.db.query('update pilar.lessons set available_at = now() where id = $1', [pending.id])
  await account.delivery(first, false)
  const state = await account.state(null)
  assert.equal(state.tracks.length, 4)
  assert.ok(state.tracks.every((t) => !t.paused))
})

test('a rolling burst limit applies to one account without charging either daily budget for denials', async (t) => {
  const env = await mockDatabase(t, 'first', true)
  const { db } = env
  await db.exec(`insert into neon_auth."user" values ('second')`)
  const first = new Account(env, 'first')
  const second = new Account(env, 'second')
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => first.reserveGeneration(false)))
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2)
  for (const r of results) {
    if (r.status === 'rejected') {
      assert.ok(status(429)(r.reason))
      assert.match(r.reason.message, /15 seconds/)
    }
  }
  await second.reserveGeneration(true)
  // Only the older reservation leaves the window. Exactly one new start can proceed.
  await db.exec(`update pilar.generation_usage set previous_attempt = now() - interval '20 seconds'
    where user_id = 'first'`)
  await first.reserveGeneration(true)
  await assert.rejects(first.reserveGeneration(false), /15 seconds/)
  const users = await db.query('select user_id, attempts from pilar.generation_usage order by user_id')
  assert.deepEqual(users.rows, [
    { user_id: 'first', attempts: 3 },
    { user_id: 'second', attempts: 1 },
  ])
  const budget = await db.query("select attempts from pilar.generation_budget where kind = 'manual'")
  assert.equal(budget.rows[0].attempts, 4)
})

test('manual capacity is shared across accounts, survives account deletion and resets at UTC midnight', async (t) => {
  const env = await mockDatabase(t, 'one', true)
  const { db } = env
  const warnings = []
  t.mock.method(console, 'warn', (entry) => warnings.push(JSON.parse(entry)))
  await db.exec(`
    set time zone 'Pacific/Kiritimati';
    insert into neon_auth."user" values ('two'), ('three'), ('four');
    update pilar.generation_budget set daily_limit = 2 where kind = 'manual';
  `)
  const attempts = await Promise.allSettled(
    ['one', 'two', 'three', 'four'].map((id) => new Account(env, id).reserveGeneration(false)),
  )
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 2)
  for (const r of attempts) {
    if (r.status === 'rejected') {
      assert.ok(status(429)(r.reason))
      assert.match(r.reason.message, /manual lessons/)
    }
  }
  assert.deepEqual(warnings, Array(2).fill({ event: 'generation_limit_reached', kind: 'manual' }))
  assert.equal((await db.query('select count(*) as n from pilar.generation_usage')).rows[0].n, 2)
  await db.exec(`delete from neon_auth."user" where id in (select user_id from pilar.generation_usage);
    insert into neon_auth."user" values ('new')`)
  const learner = new Account(env, 'new')
  await assert.rejects(learner.reserveGeneration(false), /manual lessons/)
  await db.exec("update pilar.generation_budget set utc_day = utc_day - 1 where kind = 'manual'")
  await learner.reserveGeneration(false)
  const budget = await db.query(`select attempts, utc_day = (now() at time zone 'UTC')::date as today
    from pilar.generation_budget where kind = 'manual'`)
  assert.deepEqual(budget.rows, [{ attempts: 1, today: true }])
})

test('empty scheduler polls are free and a rejected claim rolls back its lease', async (t) => {
  const env = await mockDatabase(t)
  const { db, user } = env
  const account = new Account(env, user)
  const warnings = []
  t.mock.method(console, 'warn', (entry) => warnings.push(JSON.parse(entry)))
  await db.exec(`update pilar.generation_budget set daily_limit = 0 where kind = 'manual';
    update pilar.generation_budget set daily_limit = 1 where kind = 'scheduled'`)
  await assert.rejects(account.reserveGeneration(true), /manual lessons/)
  assert.equal(await claim(env), undefined)
  await account.publish(lesson(track.id, 1), track)
  await db.exec('update pilar.tracks set next_delivery = now()')
  assert.equal((await claim(env)).id, track.id)
  assert.equal(await claim(env), undefined)
  await db.exec('update pilar.tracks set leased_until = null')
  await assert.rejects(claim(env), (error) => status(429)(error) && /scheduled lessons/.test(error.message))
  assert.deepEqual((await db.query('select leased_until from pilar.tracks')).rows, [{ leased_until: null }])
  assert.deepEqual(warnings.at(-1), { event: 'generation_limit_reached', kind: 'scheduled' })
  await db.exec(
    "update pilar.generation_budget set utc_day = utc_day - 1, daily_limit = 0 where kind = 'scheduled'",
  )
  await assert.rejects(claim(env), /scheduled lessons/)
  await db.exec("update pilar.generation_budget set daily_limit = 1 where kind = 'scheduled'")
  assert.equal((await claim(env)).id, track.id)
})

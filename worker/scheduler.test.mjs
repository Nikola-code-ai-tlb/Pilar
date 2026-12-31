import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { neonConfig } from '@neondatabase/serverless'
import { runSchedule } from './scheduler.ts'

const env = { DATABASE_URL: 'postgresql://pilar:local@ep-pilar.invalid/test' }

// Script the claim responses at the Neon HTTP boundary, including SQL errors.
function queue(t, count, code) {
  const state = { requests: 0, events: [] }
  const previous = neonConfig.fetchFunction
  t.after(() => {
    neonConfig.fetchFunction = previous
  })
  neonConfig.fetchFunction = async () => {
    const id = ++state.requests
    if (id > count && code) return Response.json({ code, message: 'private SQL details' }, { status: 400 })
    const rows = id <= count ? [[String(id), `private user ${id}`, `lease ${id}`]] : []
    const fields = ['id', 'user_id', 'lease'].map((name) => ({ name, dataTypeID: 25 }))
    return Response.json({ rows, fields, rowCount: rows.length })
  }
  for (const level of ['log', 'warn', 'error']) {
    t.mock.method(console, level, (line) => state.events.push({ level, ...JSON.parse(line) }))
  }
  return state
}

test('a busy run takes no extra leases, publishes at most two concurrently and warns at capacity', async (t) => {
  const state = queue(t, 5)
  const leases = []
  const ready = Promise.withResolvers()
  const run = runSchedule(env, async (track) => {
    leases.push([track.user_id, track.lease])
    await ready.promise
  })
  await setImmediate()
  assert.equal(state.requests, 2)
  assert.equal(leases.length, 2)
  ready.resolve()
  await run
  assert.equal(state.requests, 4)
  assert.deepEqual(
    leases,
    [1, 2, 3, 4].map((id) => [`private user ${id}`, `lease ${id}`]),
  )
  const [{ duration_ms, ...summary }] = state.events
  assert.ok(duration_ms >= 0)
  assert.deepEqual(summary, {
    level: 'warn',
    event: 'delivery_run',
    claimed: 4,
    delivered: 4,
    failed: 0,
    stop: 'batch_limit',
  })
})

test('a failed generation leaves its lease in place and later deliveries continue without leaking details', async (t) => {
  const state = queue(t, 3)
  const successful = []
  await runSchedule(env, async ({ id }) => {
    if (id === '1') throw new Error('private source text')
    successful.push(id)
  })
  assert.deepEqual(successful, ['2', '3'])
  assert.equal(state.requests, 4)
  assert.doesNotMatch(JSON.stringify(state.events), /private|lease/)
  const [failure, summary] = state.events
  assert.deepEqual(failure, { level: 'error', event: 'delivery_failed', reason: 'generation' })
  assert.equal(summary.failed, 1)
  assert.equal(summary.delivered, 2)
  assert.equal(summary.stop, 'empty')
})

test('no pending tracks requires only one claim and logs a normal empty run', async (t) => {
  const state = queue(t, 0)
  await runSchedule(env, assert.fail)
  assert.equal(state.requests, 1)
  assert.equal(state.events[0].level, 'log')
  assert.equal(state.events[0].claimed, 0)
  assert.equal(state.events[0].stop, 'empty')
})

test('no new claims after the time window closes', async (t) => {
  const state = queue(t, 5)
  let now = 0
  t.mock.method(Date, 'now', () => now)
  await runSchedule(env, async () => {
    now += 8 * 60_000
  })
  assert.equal(state.requests, 1)
  assert.equal(state.events[0].stop, 'time_limit')
  assert.equal(state.events[0].delivered, 1)
})

for (const [code, stop, level] of [
  ['PT431', 'daily_limit', 'warn'],
  ['XX000', 'claim_failed', 'error'],
]) {
  test(`${stop} stops claims and waits for active deliveries`, async (t) => {
    const state = queue(t, 1, code)
    let finished = false
    const run = runSchedule(env, async () => {
      await setImmediate()
      finished = true
    })
    if (stop === 'claim_failed') await assert.rejects(run, { message: 'delivery_claim_failed' })
    else await run
    assert.equal(finished, true)
    assert.equal(state.requests, 2)
    assert.doesNotMatch(JSON.stringify(state.events), /private|lease/)
    const summary = state.events.find(({ event }) => event === 'delivery_run')
    assert.equal(summary.level, level)
    assert.equal(summary.stop, stop)
    assert.equal(summary.delivered, 1)
  })
}

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { betaStatus } from '../../scripts/beta.mjs'
import { claim } from '../../worker/database.ts'
import { mockDatabase } from './mock.mjs'

function localInspector(db) {
  const queries = []
  class LocalClient extends EventEmitter {
    async connect() {}
    async end() {}
    query(sql) {
      queries.push(sql)
      return db.query(sql)
    }
  }
  return { queries, inspect: () => betaStatus('private connection', LocalClient) }
}

test('beta status reads one aggregate snapshot, flags work for review and checks migrations', async (t) => {
  const { db } = await mockDatabase(t, 'private reader', true)
  const { inspect, queries } = localInspector(db)
  const clean = await inspect()
  assert.equal(clean.status, 'ok')
  assert.deepEqual(clean.warnings, [])
  assert.match(queries[0], /^begin .*read only$/)
  assert.equal(queries.at(-1), 'rollback')

  await db.exec(`
    set time zone 'Pacific/Kiritimati';
    insert into pilar.tracks (user_id, target_lang, baseline_cefr, known_langs, path_topic, goal_spec,
      total_goal_days, architectural_order, cron_schedule, next_delivery)
    select 'private reader', 'ru', 'A2', '{en}', 'World News', course, 60, 'doric',
      '{"time":"10:00","timezone":"UTC","minutes":12}', now() - interval '2 minutes'
    from (values ('scheduled'), ('hidden')) f(course);
    update pilar.tracks set topic_tags = '{Literature}', source_preferences = '{"gutenberg":"hidden","guardian":"hidden"}',
      next_delivery = now() - interval '1 hour' where goal_spec = 'hidden';
    update pilar.generation_budget set utc_day = (now() at time zone 'UTC')::date - 1, attempts = daily_limit;
    insert into pilar.audio_cleanup(user_id) values ('private audio');
  `)
  const recent = await inspect()
  assert.equal(recent.status, 'ok')
  assert.equal(recent.generation_utc.manual.used, 0)
  assert.equal(recent.overdue_tracks, 1)
  assert.equal(recent.audio_queued, 1)
  assert.equal(recent.audio_due, 0)

  await db.exec(`
    update pilar.tracks set next_delivery = now() - interval '31 minutes',
      leased_until = now() + interval '5 minutes' where goal_spec = 'scheduled';
    update pilar.generation_budget set utc_day = (now() at time zone 'UTC')::date,
      attempts = 1, daily_limit = 1 where kind = 'scheduled';
    update pilar.generation_budget set daily_limit = 0 where kind = 'manual';
    insert into pilar.lessons (user_id, track_id, day, date, available_at, cefr, connector_id,
      connector_source, source_title, source_url, content)
    select user_id, id, 1, current_date, now(), 'A2', 'bbc', 'BBC', 'private title', 'https://example.org', '{}'
    from pilar.tracks where goal_spec = 'scheduled';
    insert into pilar.lesson_reports(user_id, lesson_id, reason)
    select user_id, id, 'accuracy' from pilar.lessons;
    insert into pilar.deletion_requests values ('private reader', now() - interval '25 hours');
    update pilar.audio_cleanup set queued_at = now() - interval '3 hours',
      retry_at = now() - interval '15 minutes', attempts = 3;
  `)
  const report = await inspect()
  assert.equal(report.status, 'attention')
  assert.deepEqual(report.warnings, [
    'manual_limit',
    'scheduled_limit',
    'overdue_30m',
    'deletion_requests',
    'lesson_reports',
    'audio_waiting_2h',
  ])
  assert.deepEqual(report.generation_utc.scheduled, { limit: 1, used: 1 })
  for (const key of [
    'overdue_30m',
    'overdue_leased',
    'waiting_24h',
    'reported_last_24h',
    'audio_due',
    'audio_retries',
  ]) {
    assert.equal(report[key], 1)
  }
  assert.doesNotMatch(JSON.stringify(report), /private|example.org|accuracy|user_id|lesson_id/)

  await db.exec("delete from pilar.generation_budget where kind = 'manual'")
  assert.deepEqual(await inspect(), { status: 'unavailable', reason: 'missing_budget' })
  await db.exec(
    'delete from pilar_migrations.applied where filename = (select max(filename) from pilar_migrations.applied)',
  )
  assert.deepEqual(await inspect(), { status: 'unavailable', reason: 'migrations_pending' })
})

test('unverified and banned accounts never take leases or budget and stay out of the backlog', async (t) => {
  const env = await mockDatabase(t, 'verified', true)
  const { db } = env
  const { inspect } = localInspector(db)
  await db.exec(`
    update neon_auth."user" set banned = null where id = 'verified';
    insert into neon_auth."user" (id, "emailVerified", banned)
      values ('unverified', false, false), ('banned', true, true);
    insert into pilar.deletion_requests(user_id) values ('verified');
    insert into pilar.tracks (user_id, target_lang, baseline_cefr, known_langs, path_topic, goal_spec,
      total_goal_days, architectural_order, cron_schedule, next_delivery)
    select id, 'ru', 'A2', '{en}', 'World News', 'Read the news', 60, 'doric',
      '{"time":"10:00","timezone":"UTC","minutes":12}',
      now() - case when id = 'verified' then interval '1 hour' else interval '2 hours' end
    from neon_auth."user";
  `)
  // A reversible deletion request leaves normal delivery active until removal.
  assert.equal((await inspect()).overdue_tracks, 1)
  assert.equal((await claim(env)).user_id, 'verified')
  assert.equal(await claim(env), undefined)
  assert.equal((await inspect()).generation_utc.scheduled.used, 1)
  await db.exec(`update neon_auth."user" set "emailVerified" = true where id = 'unverified'`)
  assert.equal((await claim(env)).user_id, 'unverified')
  await db.exec(`update neon_auth."user" set banned = false where id = 'banned'`)
  assert.equal((await claim(env)).user_id, 'banned')
  const report = await inspect()
  assert.equal(report.overdue_leased, 3)
  assert.equal(report.generation_utc.scheduled.used, 3)
})

test('beta status keeps connection strings and driver errors out of diagnostics', async () => {
  assert.equal((await betaStatus('')).status, 'unavailable')
  class BrokenClient extends EventEmitter {
    async connect() {
      throw new Error('private connection')
    }
    async end() {}
  }
  assert.deepEqual(await betaStatus('private connection', BrokenClient), {
    status: 'unavailable',
    reason: 'check_database_and_schema',
  })
})

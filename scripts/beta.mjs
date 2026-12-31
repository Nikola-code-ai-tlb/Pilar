import pg from 'pg'
import { pendingMigrations } from './migrate.mjs'

// No account, track, lesson or storage identifiers leave Postgres.
const snapshot = `
  with delivery as (
    select count(*)::int as overdue_tracks,
      count(*) filter (where next_delivery <= now() - interval '30 minutes')::int as overdue_30m,
      count(*) filter (where leased_until > now())::int as overdue_leased
    from pilar.tracks t join neon_auth."user" u on u.id = t.user_id
    where u."emailVerified" is true and u.banned is not true
      and t.next_delivery < now()
      and cardinality(pilar.automatic_sources(t.source_preferences, t.topic_tags)) > 0
  ), budget as (
    select jsonb_object_agg(kind, jsonb_build_object(
      'limit', daily_limit,
      'used', case when utc_day < (now() at time zone 'UTC')::date then 0 else attempts end
    )) as generation_utc
    from pilar.generation_budget where kind in ('manual', 'scheduled')
  ), removals as (
    select count(*)::int as deletion_requests,
      count(*) filter (where requested_at <= now() - interval '24 hours')::int as waiting_24h
    from pilar.deletion_requests
  ), reports as (
    select count(*)::int as lesson_reports,
      count(*) filter (where reported_at >= now() - interval '24 hours')::int as reported_last_24h
    from pilar.lesson_reports
  ), cleanup as (
    select count(*)::int as audio_queued,
      count(*) filter (where retry_at <= now())::int as audio_due,
      count(*) filter (where attempts > 0)::int as audio_retries,
      count(*) filter (where queued_at <= now() - interval '2 hours')::int as audio_waiting_2h
    from pilar.audio_cleanup
  )
  select * from delivery, budget, removals, reports, cleanup`

async function inspect(client) {
  await client.query('begin isolation level repeatable read read only')
  try {
    if ((await pendingMigrations(client)).length)
      return { status: 'unavailable', reason: 'migrations_pending' }
    const {
      rows: [counts],
    } = await client.query(snapshot)
    const warnings = []
    for (const kind of ['manual', 'scheduled']) {
      const budget = counts.generation_utc?.[kind]
      if (!budget) return { status: 'unavailable', reason: 'missing_budget' }
      if (budget.used >= budget.limit) warnings.push(kind + '_limit')
    }
    for (const key of ['overdue_30m', 'deletion_requests', 'lesson_reports', 'audio_waiting_2h']) {
      if (counts[key]) warnings.push(key)
    }
    return { status: warnings.length ? 'attention' : 'ok', warnings, ...counts }
  } finally {
    await client.query('rollback')
  }
}

export async function betaStatus(connectionString, Client = pg.Client) {
  if (!connectionString) return { status: 'unavailable', reason: 'missing_DATABASE_URL_UNPOOLED' }
  try {
    const client = new Client({ connectionString, connectionTimeoutMillis: 15000, statement_timeout: 15000 })
    // A disconnected client will also reject its next query. Suppress raw driver diagnostics.
    client.on('error', () => {})
    try {
      await client.connect()
      return await inspect(client)
    } finally {
      await client.end()
    }
  } catch {
    return { status: 'unavailable', reason: 'check_database_and_schema' }
  }
}

if (import.meta.main) {
  const report = await betaStatus(process.env.DATABASE_URL_UNPOOLED)
  console.log(JSON.stringify(report))
  process.exitCode = { ok: 0, unavailable: 1, attention: 2 }[report.status]
}

import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import pg from 'pg'

const migrations = new URL('../neon/migrations/', import.meta.url)

// Also used by the Worker preflight. This comparison must stay read-only.
export async function pendingMigrations(client, directory = migrations) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = entries.map((entry) => entry.name).sort()
  if (!files.length) throw new Error('Missing migrations')
  if (
    entries.some((entry) => !entry.isFile() || !/^\d{4}_[\w-]+\.sql$/.test(entry.name)) ||
    files.some((file, i) => Number(file.slice(0, 4)) !== i + 1)
  )
    throw new Error('Invalid migration sequence')
  const { rows } = await client.query(
    'select filename, sha256 from pilar_migrations.applied order by filename',
  )
  if (rows.some((row, i) => row.filename !== files[i])) throw new Error('Migration history changed')
  const pending = []
  for (const [i, file] of files.entries()) {
    const sql = (await readFile(new URL(file, directory), 'utf8')).replaceAll('\r\n', '\n')
    const hash = createHash('sha256').update(sql).digest('hex')
    if (rows[i]) {
      if (hash !== rows[i].sha256) throw new Error('Migration history changed')
    } else pending.push({ file, sql, hash })
  }
  return pending
}

// One direct connection holds the lock and the transaction for the whole migration.
export async function migrate(client, { production = false, directory = migrations } = {}) {
  const applied = []
  await client.query('begin')
  try {
    await client.query("set local lock_timeout = '5s'")
    if (production) {
      await client.query("set local statement_timeout = '30s'")
      await client.query("set local idle_in_transaction_session_timeout = '30s'")
    }
    await client.query("select pg_advisory_xact_lock(hashtext('pilar.migrations'))")
    const auth = await client.query(`select to_regclass('neon_auth."user"') as users`)
    if (!auth.rows[0].users) throw new Error('Missing Neon Auth')
    if (production) {
      // Automated releases may extend an existing Pilar database, never initialize one.
      const baseline = await client.query(`select to_regclass('pilar.tracks') is not null
        and to_regclass('pilar.lessons') is not null
        and exists (select 1 from pilar_migrations.applied where filename = '0009_plus_allowance.sql')
        as ready`)
      if (!baseline.rows[0].ready) throw new Error('Missing Pilar baseline')
    } else {
      await client.query('create schema if not exists pilar_migrations')
      await client.query('revoke all on schema pilar_migrations from public')
      await client.query(`create table if not exists pilar_migrations.applied (
        filename text primary key, sha256 text not null, applied_at timestamptz not null default now()
      )`)
    }
    const pending = await pendingMigrations(client, directory)
    if (production && pending.length) {
      const { checkAutomaticMigration } = await import('./migration-policy.mjs')
      for (const { sql } of pending) await checkAutomaticMigration(sql)
    }
    for (const { file, sql, hash } of pending) {
      await client.query(sql)
      await client.query('insert into pilar_migrations.applied (filename, sha256) values ($1, $2)', [
        file,
        hash,
      ])
      applied.push(file)
    }
    if (production && (await pendingMigrations(client, directory)).length)
      throw new Error('Incomplete migration history')
    await client.query('commit')
    return applied
  } catch (error) {
    await client.query('rollback').catch(() => {})
    throw error
  }
}

if (import.meta.main) {
  const connectionString = process.env.DATABASE_URL_UNPOOLED
  if (!connectionString) {
    console.error('Set DATABASE_URL_UNPOOLED to the direct Neon connection in .env.neon before migrating.')
    process.exitCode = 1
  } else {
    const client = new pg.Client({ connectionString, connectionTimeoutMillis: 15000 })
    try {
      await client.connect()
      const applied = await migrate(client)
      console.log(applied.length ? 'Applied ' + applied.join(', ') : 'Pilar schema is up to date.')
    } catch (error) {
      if (error.message === 'Missing Neon Auth')
        console.error('Enable Neon Auth on this branch and database first.')
      else if (error.message === 'Migration history changed')
        console.error('Migration history changed. Restore the original files and add a new migration.')
      else
        console.error(
          'Migration failed. Check the direct connection, schema and privileges.',
          error.code ?? '',
        )
      process.exitCode = 1
    } finally {
      await client.end()
    }
  }
}

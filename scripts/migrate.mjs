import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import pg from 'pg'

const directory = new URL('../neon/migrations/', import.meta.url)

// Also used by the Worker preflight. This comparison must stay read-only.
export async function pendingMigrations(client) {
  const files = (await readdir(directory)).filter((file) => /^\d+_[\w-]+\.sql$/.test(file)).sort()
  if (!files.length) throw new Error('Missing migrations')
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
export async function migrate(client) {
  const applied = []
  await client.query('begin')
  try {
    await client.query("set local lock_timeout = '10s'")
    await client.query("select pg_advisory_xact_lock(hashtext('pilar.migrations'))")
    const auth = await client.query(`select to_regclass('neon_auth."user"') as users`)
    if (!auth.rows[0].users) throw new Error('Missing Neon Auth')
    await client.query('create schema if not exists pilar_migrations')
    await client.query('revoke all on schema pilar_migrations from public')
    await client.query(`create table if not exists pilar_migrations.applied (
      filename text primary key, sha256 text not null, applied_at timestamptz not null default now()
    )`)
    for (const { file, sql, hash } of await pendingMigrations(client)) {
      await client.query(sql)
      await client.query('insert into pilar_migrations.applied (filename, sha256) values ($1, $2)', [
        file,
        hash,
      ])
      applied.push(file)
    }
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

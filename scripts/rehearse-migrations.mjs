import assert from 'node:assert/strict'
import { cp, mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import pg from 'pg'
import { migrate, pendingMigrations } from './migrate.mjs'

// Never accept a connection URL. Only the disposable CI service should run this fixture.
const password = process.env.REHEARSAL_PASSWORD
const port = Number(process.env.REHEARSAL_PORT)
if (
  !password ||
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535 ||
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED
)
  throw new Error('Run the rehearsal with only the local PostgreSQL test credentials.')
const client = new pg.Client({
  host: '127.0.0.1',
  port,
  database: 'pilar_rehearsal',
  user: 'postgres',
  password,
  ssl: false,
  connectionTimeoutMillis: 10000,
})

async function checkUpgradeAndRollback(lastFile) {
  const fixture = await mkdtempDisposable(join(tmpdir(), 'pilar-migrations-'))
  try {
    const directory = pathToFileURL(join(fixture.path, 'migrations') + sep)
    await cp(new URL('../neon/migrations/', import.meta.url), directory, { recursive: true })
    const options = { production: true, directory }
    let number = Number(lastFile.split('_')[0])
    async function append(sql) {
      const name = String(++number).padStart(4, '0') + '_rehearsal.sql'
      await writeFile(new URL(name, directory), sql)
      return name
    }
    const first = await append('create table pilar.release_rehearsal (id integer);')
    assert.deepEqual(await migrate(client, options), [first])
    assert.deepEqual(await migrate(client, options), [])

    // The duplicate column must roll back both pending files and leave the earlier release intact.
    await append('alter table pilar.release_rehearsal add column probe text;')
    await append('alter table pilar.release_rehearsal add column probe integer;')
    await assert.rejects(migrate(client, options), { code: '42701' })
    const { fields } = await client.query('select * from pilar.release_rehearsal limit 0')
    assert.deepEqual(
      fields.map((field) => field.name),
      ['id'],
    )
    const { rows } = await client.query('select filename from pilar_migrations.applied where filename > $1', [
      lastFile,
    ])
    assert.deepEqual(rows, [{ filename: first }])
  } finally {
    await fixture.remove()
  }
}

try {
  await client.connect()
  const target = await client.query(
    "select current_database() = 'pilar_rehearsal' and current_user = 'postgres' as ok",
  )
  assert.equal(target.rows[0].ok, true)
  await client.query(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, "emailVerified" boolean, banned boolean)`)
  const applied = await migrate(client)
  assert.ok(applied.length > 0)
  assert.deepEqual(await migrate(client, { production: true }), [])
  assert.deepEqual(await pendingMigrations(client), [])
  await checkUpgradeAndRollback(applied.at(-1))
  console.log(`Rehearsed ${applied.length} migrations, upgrade, repeat deployment and failed batch rollback.`)
} finally {
  await client.end()
}

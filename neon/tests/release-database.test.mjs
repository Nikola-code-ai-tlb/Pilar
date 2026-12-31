import assert from 'node:assert/strict'
import { cp, mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { migrate, pendingMigrations } from '../../scripts/migrate.mjs'
import { checkAutomaticMigration } from '../../scripts/migration-policy.mjs'
import { releaseConnection, releaseDatabase } from '../../scripts/release-database.mjs'

const target = {
  DATABASE_URL_UNPOOLED:
    'postgresql://fixture:example@ep-example.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require',
  PILAR_AUTH_URL: 'https://ep-example.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth',
  NEON_BRANCH_ID: 'br-example',
}

test('release accepts only the direct TLS endpoint for the configured Auth database', () => {
  const options = releaseConnection(target)
  assert.equal(options.ssl.rejectUnauthorized, true)
  assert.equal(options.enableChannelBinding, true)
  for (const [key, value] of [
    ['PILAR_AUTH_URL', ''],
    ['NEON_BRANCH_ID', ''],
    ['DATABASE_URL_UNPOOLED', target.DATABASE_URL_UNPOOLED.replace('ep-example', 'ep-example-pooler')],
    ['DATABASE_URL_UNPOOLED', target.DATABASE_URL_UNPOOLED.replace('neondb', 'staging')],
    ['DATABASE_URL_UNPOOLED', target.DATABASE_URL_UNPOOLED.replace('require', 'disable')],
    ['DATABASE_URL_UNPOOLED', target.DATABASE_URL_UNPOOLED.replace('ep-example', 'ep-unrelated')],
    ['DATABASE_URL_UNPOOLED', target.DATABASE_URL_UNPOOLED.replace('neon.tech', 'neon.tech.example')],
  ])
    assert.throws(() => releaseConnection({ ...target, [key]: value }))
})

test('a mismatched, unknown or read-only Neon branch stops before BEGIN', async () => {
  for (const expected of [false, null]) {
    const client = {
      async query(sql, values) {
        assert.match(sql, /neon\.branch_id/)
        assert.match(sql, /pg_is_in_recovery/)
        assert.deepEqual(values, ['br-example'])
        return { rows: [{ expected }] }
      },
    }
    await assert.rejects(releaseDatabase(client, 'br-example'), /Unexpected production target/)
  }
})

test('automatic SQL accepts additive changes and parses routine bodies as a single statement', async () => {
  await checkAutomaticMigration(`
    create type pilar.visibility as enum ('shown','hidden');
    create table pilar.notes (id int primary key, name text);
    alter table pilar.tracks add column note text, add column visible boolean not null default true;
    create index notes_by_name on pilar.notes(name);
    create function pilar.tip() returns text language plpgsql security invoker
      as $$ begin return 'commit; drop table'; end; $$;
    revoke all on function pilar.tip() from public;
    revoke all on pilar.notes from public;`)
})

test('automatic SQL blocks destructive, cross-schema and transaction-breaking migrations', async () => {
  for (const sql of [
    '-- empty',
    'create table public.test (id int)',
    'alter table pilar_migrations.applied add column test text',
    'alter table pilar.tracks add column x int, drop column id',
    'alter table pilar.tracks add column x text not null',
    'alter table pilar.tracks add column x int not null default null',
    'alter table pilar.tracks add column x serial',
    'alter table pilar.tracks add column x timestamptz default now()',
    'alter table pilar.tracks rename to old_tracks',
    'create unique index name on pilar.tracks (id)',
    'create index concurrently name on pilar.tracks (id)',
    'alter table pilar.tracks add column a text; /* unrelated */ commit; begin',
    'create table pilar.safe (id int); delete from pilar.tracks',
    'do $$ begin truncate pilar.tracks; end; $$',
    'grant all on pilar.tracks to public',
    'create function pilar.test() returns integer language sql security definer as $$select 1$$',
    'create or replace function pilar.test() returns integer language sql as $$select 1$$',
    'set local lock_timeout = 0',
  ])
    await assert.rejects(checkAutomaticMigration(sql), /Migration requires review/, sql)
})

test('production requires the baseline and checks every file before executing pending SQL', async (t) => {
  const db = await PGlite.create()
  t.after(() => db.close())
  const queries = []
  const client = {
    async query(sql, params) {
      queries.push(sql)
      return params ? db.query(sql, params) : (await db.exec(sql)).at(-1)
    },
  }
  await db.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, "emailVerified" boolean, banned boolean)`)
  await assert.rejects(migrate(client, { production: true }), /does not exist/)
  assert.equal((await db.query("select to_regclass('pilar.tracks') as name")).rows[0].name, null)
  const files = await migrate(client)
  const tmp = await mkdtempDisposable(join(tmpdir(), 'pilar-release-'))
  t.after(() => tmp.remove())
  const directory = pathToFileURL(join(tmp.path, 'migrations') + sep)
  await cp(new URL('../migrations/', import.meta.url), directory, { recursive: true })
  const options = { production: true, directory }
  const file = (offset) => new URL(String(files.length + offset).padStart(4, '0') + '_test.sql', directory)
  const good = 'alter table pilar.tracks add column pending_test text'
  await writeFile(file(2), 'rollback;')
  await assert.rejects(pendingMigrations(client, directory), /Invalid migration sequence/)
  await writeFile(file(1), good)
  await assert.rejects(migrate(client, options), /Migration requires review/)
  assert.ok(!queries.includes(good))
  await writeFile(file(2), good)
  await assert.rejects(migrate(client, options), /already exists/)
  assert.deepEqual(await pendingMigrations(client), [])
  await writeFile(file(2), 'alter table pilar.tracks add column another_test integer')
  assert.equal((await migrate(client, options)).length, 2)
  assert.deepEqual(await migrate(client, options), [])
  await writeFile(file(1), good + '; -- changed')
  await assert.rejects(migrate(client, options), /Migration history changed/)
  await writeFile(new URL('untracked.sql', directory), good)
  await assert.rejects(pendingMigrations(client, directory), /Invalid migration sequence/)
})

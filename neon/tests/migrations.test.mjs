import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { migrate } from '../../scripts/migrate.mjs'
import { connectors, topics } from '../../src/model.ts'

test('migrations require managed auth, run once and detect changed history', async (t) => {
  const db = await PGlite.create()
  t.after(() => db.close())
  // Match pg's simple query support for multi-statement SQL and function bodies.
  const client = {
    query: async (sql, params) => (params ? db.query(sql, params) : (await db.exec(sql)).at(-1)),
  }
  await assert.rejects(migrate(client), /Missing Neon Auth/)
  await db.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, "emailVerified" boolean, banned boolean)`)
  const applied = await migrate(client)
  assert.ok(applied.includes('0001_pilar.sql'))
  assert.deepEqual(await migrate(client), [])
  // Every topic offered in the reader must schedule exactly the same set of publishers.
  for (const topic of topics) {
    const expected = connectors
      .filter((c) => c.tags.includes(topic))
      .map((c) => c.id)
      .sort()
    const { rows } = await db.query("select pilar.automatic_sources('{}',array[$1::text]) as ids", [topic])
    assert.ok(expected.length, topic)
    assert.deepEqual(rows[0].ids.sort(), expected, topic)
  }
  await db.exec("update pilar_migrations.applied set sha256 = 'drift' where filename = '0001_pilar.sql'")
  await assert.rejects(migrate(client), /Migration history changed/)
  assert.deepEqual((await db.query('select id from pilar.tracks')).rows, [])
})

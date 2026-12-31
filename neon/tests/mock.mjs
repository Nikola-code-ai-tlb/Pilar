import { PGlite } from '@electric-sql/pglite'
import { neonConfig } from '@neondatabase/serverless'
import { migrate } from '../../scripts/migrate.mjs'

// Exercise the real driver and SQL entirely in memory. This never reads deployment credentials.
export async function mockDatabase(t, user = crypto.randomUUID(), textIds = false) {
  const db = await PGlite.create()
  const previous = neonConfig.fetchFunction
  t.after(async () => {
    neonConfig.fetchFunction = previous
    await db.close()
  })
  await db.exec(
    `create schema neon_auth; create table neon_auth."user"(id ${textIds ? 'text' : 'uuid'} primary key,
      "emailVerified" boolean not null default true, banned boolean default false);`,
  )
  await db.query('insert into neon_auth."user" values ($1)', [user])
  await migrate({
    query: async (sql, params) => (params ? db.query(sql, params) : (await db.exec(sql)).at(-1)),
  })

  // Neon HTTP returns raw PostgreSQL text. Leave parsing to the serverless driver.
  const parsers = Object.fromEntries(Object.keys(db.parsers).map((oid) => [oid, (value) => value]))
  neonConfig.fetchFunction = async (_, init) => {
    const { query, params } = JSON.parse(init.body)
    try {
      const { fields, rows } = await db.query(query, params, { rowMode: 'array', parsers })
      return Response.json({ fields, rows, rowCount: rows.length })
    } catch ({ code, message }) {
      return Response.json({ code, message }, { status: 400 })
    }
  }
  return { db, user, DATABASE_URL: 'postgresql://pilar:local@ep-pilar.invalid/test' }
}

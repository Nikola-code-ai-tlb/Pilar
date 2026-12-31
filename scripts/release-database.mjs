import pg from 'pg'
import { migrate, pendingMigrations } from './migrate.mjs'

export function releaseConnection({ DATABASE_URL_UNPOOLED, PILAR_AUTH_URL, NEON_BRANCH_ID }) {
  const db = new URL(DATABASE_URL_UNPOOLED)
  const auth = new URL(PILAR_AUTH_URL)
  const host = db.hostname
  if (
    !/^br-[a-z0-9-]+$/.test(NEON_BRANCH_ID ?? '') ||
    !['postgres:', 'postgresql:'].includes(db.protocol) ||
    !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(host) ||
    host.includes('-pooler.') ||
    !db.username ||
    !db.password ||
    db.hash ||
    (db.port && db.port !== '5432') ||
    !/^\/[a-zA-Z0-9_-]+$/.test(db.pathname) ||
    !['require', 'verify-full'].includes(db.searchParams.get('sslmode')) ||
    auth.href !== 'https://' + host.replace('.', '.neonauth.') + db.pathname + '/auth'
  )
    throw new Error('Unexpected production target')

  // Explicit options keep URL parameters from overriding TLS or directing pg elsewhere.
  return {
    host,
    port: 5432,
    user: decodeURIComponent(db.username),
    password: decodeURIComponent(db.password),
    database: db.pathname.slice(1),
    ssl: { rejectUnauthorized: true },
    enableChannelBinding: true,
    connectionTimeoutMillis: 15000,
    application_name: 'pilar-release',
  }
}

export async function releaseDatabase(client, branch) {
  const target = await client.query(
    "select current_setting('neon.branch_id', true) = $1 and not pg_is_in_recovery() as expected",
    [branch],
  )
  if (target.rows[0]?.expected !== true) throw new Error('Unexpected production target')
  const applied = await migrate(client, { production: true })
  // Check the committed history before allowing the new Worker to receive traffic.
  if ((await pendingMigrations(client)).length) throw new Error('Incomplete migration history')
  return applied.length
}

if (import.meta.main) {
  let client
  try {
    client = new pg.Client(releaseConnection(process.env))
    await client.connect()
    const count = await releaseDatabase(client, process.env.NEON_BRANCH_ID)
    console.log('Production migration history verified. Applied ' + count + ' new migrations.')
  } catch (error) {
    // Driver and parser errors can contain connection details, SQL or row values.
    const messages = [
      'Unexpected production target',
      'Missing Neon Auth',
      'Missing Pilar baseline',
      'Invalid migration sequence',
      'Migration history changed',
      'Migration requires review',
      'Incomplete migration history',
    ]
    console.error(messages.includes(error.message) ? error.message : 'Production database check failed.')
    process.exitCode = 1
  } finally {
    await client?.end().catch(() => {
      process.exitCode = 1
    })
  }
}

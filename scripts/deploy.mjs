import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { neon } from '@neondatabase/serverless'
import { pendingMigrations } from './migrate.mjs'
import { loadEnv } from 'vite'
import { checkAuth } from './beta-auth.mjs'
import { verifyBilling } from './verify-billing.mjs'
import { billingConfig } from '../worker/billingPlan.ts'

// Use the project's pinned binaries via pnpm, including on Windows. No secrets on argv.
function run(args, extraEnv = {}) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  })
  if (result.status !== 0) throw new Error('Failed to run pnpm ' + args.slice(0, 2).join(' '))
}

function project() {
  if (!existsSync('.neon'))
    throw new Error('Link the intended project and branch with pnpm exec neon link first.')
  const { projectId, branch } = JSON.parse(readFileSync('.neon', 'utf8'))
  if (!projectId || !branch) throw new Error('Select a Neon project and branch first.')
  return { projectId, branch }
}

function speechSecret(create = false) {
  const path = '.env.speech'
  if (create && !existsSync(path)) {
    writeFileSync(path, 'SPEECH_SECRET=' + randomBytes(32).toString('hex') + '\n', {
      mode: 0o600,
      flag: 'wx',
    })
  }
  const value = existsSync(path) && parseEnv(readFileSync(path, 'utf8')).SPEECH_SECRET
  if (!value || value.length < 32)
    throw new Error('Missing or invalid .env.speech. Run pnpm deploy:neon first.')
  return value
}

export function workerSecrets(settings, branch, secret) {
  const {
    NEON_BRANCH_ID: id,
    NEON_BRANCH: name,
    NEON_FUNCTION_HOST_SUFFIX: suffix,
    DATABASE_URL,
    NEON_AUTH_BASE_URL,
  } = settings
  if (!id || (branch !== id && branch !== name))
    throw new Error('Neon branch changed. Run pnpm deploy:neon again.')
  if (!DATABASE_URL || !NEON_AUTH_BASE_URL || !suffix)
    throw new Error('Incomplete Neon settings. Run pnpm deploy:neon first.')
  const auth = new URL(NEON_AUTH_BASE_URL)
  const db = new URL(DATABASE_URL)
  const speech = new URL('https://' + id + '-speech' + suffix)
  if (
    auth.protocol !== 'https:' ||
    !auth.hostname.endsWith('.neon.tech') ||
    auth.username ||
    auth.password ||
    auth.search ||
    auth.hash ||
    !['postgres:', 'postgresql:'].includes(db.protocol) ||
    !db.hostname.endsWith('.neon.tech') ||
    !db.password ||
    !speech.hostname.endsWith('.neon.tech') ||
    !suffix.startsWith('.compute.') ||
    db.hostname.replace('-pooler.', '.') !== auth.hostname.replace('.neonauth.', '.') ||
    !db.hostname.endsWith(suffix.replace('.compute.', '.'))
  )
    throw new Error('Expected matching Neon Postgres, Auth and Functions endpoints.')
  return {
    DATABASE_URL,
    NEON_AUTH_URL: auth.href.replace(/\/+$/, ''),
    SPEECH_URL: speech.href,
    SPEECH_SECRET: secret,
  }
}

function deployNeon({ projectId, branch }) {
  const target = ['--project-id', projectId, '--branch', branch]
  run(['exec', 'neon', 'deploy', ...target, '--no-env-pull'], { SPEECH_SECRET: speechSecret(true) })
  run([
    'exec',
    'neon',
    'env',
    'pull',
    ...target,
    '--file',
    '.env.neon',
    '-e',
    'DATABASE_URL,DATABASE_URL_UNPOOLED,NEON_AUTH_BASE_URL,NEON_BRANCH,NEON_BRANCH_ID,NEON_FUNCTION_HOST_SUFFIX',
  ])
  const settings = parseEnv(readFileSync('.env.neon', 'utf8'))
  workerSecrets(settings, branch, speechSecret())
  if (!settings.DATABASE_URL_UNPOOLED) throw new Error('Missing direct connection to the selected branch.')
  run(['db:migrate'], { DATABASE_URL_UNPOOLED: settings.DATABASE_URL_UNPOOLED })
}

export async function verifyWorkerSchema(databaseUrl) {
  let failure
  try {
    const sql = neon(databaseUrl, {
      fullResults: true,
      fetchOptions: { redirect: 'error', signal: AbortSignal.timeout(15000) },
    })
    const pending = await pendingMigrations(sql)
    if (pending.length)
      failure = 'Database migrations are pending. Verify the branch and run pnpm deploy:neon first.'
  } catch (error) {
    // Driver errors can expose provider details. Only report the failed check.
    failure =
      error?.message === 'Migration history changed'
        ? 'Migration history changed. Check the branch and restore the original migrations.'
        : 'Could not verify migration history. Check the Neon branch and database access.'
  }
  if (failure) throw new Error(failure)
}

// The beta packaging path has no provider calls and passes only public build
// settings to Vite. A stray local environment flag must not enable Google or billing.
function buildBeta(endpoint) {
  if (!endpoint) throw new Error('Set VITE_NEON_AUTH_URL or prepare .env.neon before building the beta.')
  run(['build'], {
    VITE_NEON_AUTH_URL: endpoint,
    VITE_GOOGLE_AUTH: 'false',
    VITE_BILLING: 'false',
    VITE_SUPPORT_CHECKOUT: '',
    VITE_SUPPORT_PORTAL: '',
    VITE_SUPPORT_MONTHLY_PRICE: '',
    VITE_SPONSOR_NAME: '',
    VITE_SPONSOR_MESSAGE: '',
    VITE_SPONSOR_URL: '',
    VITE_SPONSOR_ARTICLES: '',
  })
  run(['exec', 'node', 'scripts/check-shell.mjs', '--email-only'])
}

export function productionSettings(endpoint, env) {
  if (!endpoint) throw new Error('Set VITE_NEON_AUTH_URL or prepare .env.neon before building.')
  if (env.VITE_SUPPORT_CHECKOUT || env.VITE_SUPPORT_PORTAL || env.VITE_SUPPORT_MONTHLY_PRICE)
    throw new Error('Remove legacy public support links before building for production.')
  for (const key of ['VITE_BILLING', 'VITE_GOOGLE_AUTH']) {
    if (env[key] && !['true', 'false'].includes(env[key])) throw new Error('Invalid ' + key)
  }
  return {
    VITE_NEON_AUTH_URL: endpoint,
    VITE_GOOGLE_AUTH: env.VITE_GOOGLE_AUTH || 'false',
    VITE_BILLING: env.VITE_BILLING || 'false',
  }
}

export function billingSecrets(origin, env) {
  const values = {
    STRIPE_PRICE_ID: env.STRIPE_PRICE_ID,
    STRIPE_PORTAL_CONFIGURATION_ID: env.STRIPE_PORTAL_CONFIGURATION_ID,
    STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: env.STRIPE_WEBHOOK_SECRET,
    BILLING_ORIGIN: env.BILLING_ORIGIN,
    BILLING_CHECKOUT: env.BILLING_CHECKOUT || 'false',
    BILLING_MANAGED_APPROVED: env.BILLING_MANAGED_APPROVED || 'false',
    BILLING_SERBIA: env.BILLING_SERBIA || 'false',
  }
  if (values.BILLING_ORIGIN !== origin || !billingConfig(values))
    throw new Error('Check billing credentials, mode and the matching public HTTPS origin.')
  return values
}

function buildProduction(settings) {
  run(['build'], settings)
  const flags = ['--production']
  if (settings.VITE_GOOGLE_AUTH === 'true') flags.push('--google')
  if (settings.VITE_BILLING === 'true') flags.push('--membership')
  run(['exec', 'node', 'scripts/check-shell.mjs', ...flags])
}

async function deployWorker({ projectId, branch }, production = false) {
  if (!existsSync('.env.neon')) throw new Error('Run pnpm deploy:neon before publishing the Worker.')
  const secrets = workerSecrets(parseEnv(readFileSync('.env.neon', 'utf8')), branch, speechSecret())
  let settings
  secrets.BILLING_CHECKOUT = 'false'
  if (production) {
    const env = loadEnv('production', process.cwd(), 'VITE_')
    settings = productionSettings(secrets.NEON_AUTH_URL, env)
    const origin = env.VITE_PILAR_ORIGIN
    if (!origin?.startsWith('https://') || new URL(origin).origin !== origin || !env.VITE_CONTACT_EMAIL)
      throw new Error(
        'Set VITE_PILAR_ORIGIN to the exact HTTPS origin and VITE_CONTACT_EMAIL to a support inbox.',
      )
    const auth = checkAuth({
      projectId,
      branch,
      production: true,
      google: settings.VITE_GOOGLE_AUTH === 'true',
      origin,
    })
    if (auth.status !== 'ok')
      throw new Error(
        'Resolve Neon Auth settings before publishing. ' + (auth.reason || auth.warnings.join(', ')),
      )
    if (settings.VITE_BILLING === 'true') {
      const file = existsSync('.env.billing') ? parseEnv(readFileSync('.env.billing', 'utf8')) : {}
      const billing = billingSecrets(origin, { ...file, ...process.env })
      if (billing.BILLING_CHECKOUT === 'true') await verifyBilling(billing)
      Object.assign(secrets, billing)
    }
  }
  await verifyWorkerSchema(secrets.DATABASE_URL)
  const response = await fetch(secrets.SPEECH_URL, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + secrets.SPEECH_SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Hello.', language: 'en', speed: 'native' }),
  })
  if (!response.ok || !response.headers.has('X-Word-Marks') || (await response.arrayBuffer()).byteLength < 44)
    throw new Error('Speech check failed. The Worker was not published.')
  if (settings) buildProduction(settings)
  else buildBeta(secrets.NEON_AUTH_URL)
  const file = '.env.pilar-' + randomUUID() + '.json'
  writeFileSync(file, JSON.stringify(secrets), { mode: 0o600, flag: 'wx' })
  try {
    run(['exec', 'wrangler', 'deploy', '--secrets-file', file])
  } finally {
    unlinkSync(file)
  }
}

if (import.meta.main) {
  try {
    if (['build-beta', 'build-production'].includes(process.argv[2])) {
      const env = loadEnv('production', process.cwd(), 'VITE_')
      const endpoint =
        env.VITE_NEON_AUTH_URL ||
        (existsSync('.env.neon') && parseEnv(readFileSync('.env.neon', 'utf8')).NEON_AUTH_BASE_URL)
      if (process.argv[2] === 'build-production') buildProduction(productionSettings(endpoint, env))
      else buildBeta(endpoint)
    } else if (process.argv[2] === 'neon') deployNeon(project())
    else if (process.argv[2] === 'worker') await deployWorker(project())
    else if (process.argv[2] === 'production') await deployWorker(project(), true)
    else throw new Error('Choose deploy:neon or deploy:worker.')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

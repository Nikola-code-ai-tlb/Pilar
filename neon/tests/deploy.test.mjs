import { test } from 'node:test'
import assert from 'node:assert/strict'
import { neonConfig } from '@neondatabase/serverless'
import {
  billingSecrets,
  productionSettings,
  verifyWorkerSchema,
  workerSecrets,
} from '../../scripts/deploy.mjs'
import { mockDatabase } from './mock.mjs'

const settings = {
  NEON_BRANCH_ID: 'br-example',
  NEON_BRANCH: 'production',
  NEON_FUNCTION_HOST_SUFFIX: '.compute.c-8.us-east-2.aws.neon.tech',
  NEON_AUTH_BASE_URL: 'https://ep-example.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth',
  DATABASE_URL:
    'postgresql://example:fake@ep-example-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require',
  DATABASE_URL_UNPOOLED: 'unused',
}

test('production build passes only intended public settings and keeps sandbox secrets isolated', () => {
  const env = {
    VITE_GOOGLE_AUTH: 'true',
    VITE_BILLING: 'true',
    BILLING_ORIGIN: 'https://staging.example.org',
    STRIPE_SECRET_KEY: 'rk_test_example',
    STRIPE_WEBHOOK_SECRET: 'whsec_example',
    STRIPE_PRICE_ID: 'price_sample',
    STRIPE_PORTAL_CONFIGURATION_ID: 'bpc_pilar',
    unrelated: 'private',
  }
  assert.deepEqual(productionSettings(settings.NEON_AUTH_BASE_URL, env), {
    VITE_GOOGLE_AUTH: 'true',
    VITE_BILLING: 'true',
    VITE_NEON_AUTH_URL: settings.NEON_AUTH_BASE_URL,
  })
  assert.throws(() => productionSettings('', env))
  assert.throws(() =>
    productionSettings(settings.NEON_AUTH_BASE_URL, { ...env, VITE_SUPPORT_CHECKOUT: 'legacy' }),
  )
  assert.throws(() => billingSecrets('https://other.example.org', env))
  assert.throws(() => billingSecrets(env.BILLING_ORIGIN, { ...env, STRIPE_WEBHOOK_SECRET: undefined }))
  const secrets = billingSecrets(env.BILLING_ORIGIN, env)
  assert.equal(secrets.BILLING_CHECKOUT, 'false')
  assert.equal(secrets.unrelated, undefined)
  assert.equal(secrets.VITE_GOOGLE_AUTH, undefined)
})

test('Worker deployment uses only the four required values from the selected branch', () => {
  for (const branch of [settings.NEON_BRANCH_ID, settings.NEON_BRANCH]) {
    assert.deepEqual(workerSecrets(settings, branch, 'test'), {
      DATABASE_URL: settings.DATABASE_URL,
      NEON_AUTH_URL: settings.NEON_AUTH_BASE_URL,
      SPEECH_URL: 'https://br-example-speech.compute.c-8.us-east-2.aws.neon.tech/',
      SPEECH_SECRET: 'test',
    })
  }
  assert.throws(() => workerSecrets(settings, 'preview', 'test'), /branch changed/)
  for (const change of [
    { NEON_AUTH_BASE_URL: settings.NEON_AUTH_BASE_URL.replace('ep-example', 'ep-wrong') },
    { NEON_FUNCTION_HOST_SUFFIX: '.compute.example.org' },
    { DATABASE_URL: '' },
  ]) {
    assert.throws(() => workerSecrets({ ...settings, ...change }, 'production', 'test'))
  }
})

test('Worker preflight only reads migration history and blocks missing or changed files', async (t) => {
  const { db, DATABASE_URL } = await mockDatabase(t)
  const check = () => verifyWorkerSchema(DATABASE_URL)
  const query = neonConfig.fetchFunction
  const statements = []
  neonConfig.fetchFunction = async (url, init) => {
    statements.push(JSON.parse(init.body).query)
    return query(url, init)
  }
  await check()
  await db.exec(
    'begin; delete from pilar_migrations.applied where filename = (select max(filename) from pilar_migrations.applied)',
  )
  await assert.rejects(check(), /migrations are pending/)
  await db.exec('rollback')
  await db.exec(
    "insert into pilar_migrations.applied (filename, sha256) values ('9999_unknown.sql', 'newer')",
  )
  await assert.rejects(check(), /Migration history changed/)
  await db.exec(
    "delete from pilar_migrations.applied where filename = '9999_unknown.sql'; update pilar_migrations.applied set sha256 = 'changed'",
  )
  await assert.rejects(check(), /Migration history changed/)
  assert.equal(statements.length, 4)
  for (const sql of statements)
    assert.match(sql, /^select [\w, ]+ from pilar_migrations\.applied order by filename$/i)
  neonConfig.fetchFunction = async () => {
    throw new Error('Private connection details')
  }
  await assert.rejects(check(), {
    message: 'Could not verify migration history. Check the Neon branch and database access.',
  })
})

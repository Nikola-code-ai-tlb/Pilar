import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAuth } from '../../scripts/beta-auth.mjs'

function setup() {
  const link = { projectId: 'project', branch: 'br-one' }
  const email = {
    enabled: true,
    disable_sign_up: false,
    email_verification_method: 'otp',
    require_email_verification: true,
    send_verification_email_on_sign_up: true,
    send_verification_email_on_sign_in: false,
    revoke_sessions_on_password_reset: true,
  }
  const values = {
    'config email-password get': email,
    'config email-provider get': { type: 'standard' },
    'oauth-provider list': [],
    'domain allow-localhost get': { allow_localhost: false },
    'domain list': [{ domain: 'https://pilar.example.org' }],
  }
  const read = (project, branch, args) => {
    assert.equal(project, link.projectId)
    assert.equal(branch, link.branch)
    assert.ok(Object.hasOwn(values, args.join(' ')))
    return values[args.join(' ')]
  }
  return { link, read, email, values }
}

test('auth preflight uses only read commands and flags configuration that would break an email-only launch', () => {
  const { link, read, email, values } = setup()
  assert.equal(checkAuth(link, read).status, 'ok')
  values['oauth-provider list'].push({ id: 'google', secret: 'private' })
  values['domain allow-localhost get'].allow_localhost = true
  email.revoke_sessions_on_password_reset = false
  const report = checkAuth(link, read)
  assert.equal(report.status, 'attention')
  assert.deepEqual(report.warnings, [
    'revoke_sessions_on_reset',
    'disable_social_providers',
    'disable_localhost_on_production',
  ])
  assert.ok(!JSON.stringify(report).includes('private'))
  email.require_email_verification = false
  assert.ok(checkAuth(link, read).warnings.includes('require_signup_verification_by_code'))
  assert.deepEqual(
    checkAuth(link, () => {
      throw new Error('private token')
    }),
    { status: 'unavailable', reason: 'check_neon_cli_access' },
  )
})

test('production requires a trusted origin, private Google client and custom sender without leaking details', () => {
  const { link, read, values } = setup()
  const settings = { ...link, google: true, origin: 'https://pilar.example.org' }
  const check = () => checkAuth(settings, read)
  assert.deepEqual(check().warnings, ['enable_google'])
  const provider = { id: 'google', type: 'shared', client_id: 'private', client_secret: 'secret' }
  values['oauth-provider list'].push(provider)
  values['config email-provider get'].type = 'shared'
  settings.origin = 'https://untrusted.example.org'
  assert.deepEqual(check(), {
    status: 'attention',
    warnings: ['use_custom_google_credentials', 'trust_pilar_origin', 'use_custom_smtp'],
    trusted_origin_count: 1,
  })
  settings.origin = 'https://pilar.example.org'
  values['config email-provider get'].type = 'standard'
  provider.type = 'standard'
  assert.deepEqual(check(), { status: 'ok', warnings: [], trusted_origin_count: 1 })
  values['oauth-provider list'].push({ id: 'github', type: 'shared' })
  assert.deepEqual(check().warnings, ['check_other_social_providers'])
  values['domain list'].push({ domain: 'https://*.example.org' })
  assert.ok(check().warnings.includes('check_trusted_origins'))
})

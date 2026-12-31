import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { loadEnv } from 'vite'

// Only query the linked branch. Never print CLI output or a provider object.
function readSetting(project, branch, command) {
  const args = [
    '--silent',
    'exec',
    'neon',
    'neon-auth',
    ...command,
    '--project-id',
    project,
    '--branch',
    branch,
    '--output',
    'json',
    '--no-color',
  ]
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.status !== 0) throw new Error('auth_config_unavailable')
  return JSON.parse(result.stdout)
}

export function checkAuth(
  { projectId, branch, google = false, production = google, origin },
  read = readSetting,
) {
  try {
    if (!projectId || !branch) return { status: 'unavailable', reason: 'missing_project_or_branch' }
    const get = (...cmd) => read(projectId, branch, cmd)
    const email = get('config', 'email-password', 'get')
    const providers = get('oauth-provider', 'list')
    const local = get('domain', 'allow-localhost', 'get')
    const domains = get('domain', 'list')
    if (!Array.isArray(providers) || !Array.isArray(domains)) throw new Error('unexpected_output')
    const warnings = []
    if (!email.enabled || email.disable_sign_up !== false) warnings.push('enable_email_signup')
    if (
      email.email_verification_method !== 'otp' ||
      !email.require_email_verification ||
      !email.send_verification_email_on_sign_up
    )
      warnings.push('require_signup_verification_by_code')
    if (email.send_verification_email_on_sign_in !== false) warnings.push('avoid_duplicate_signin_codes')
    if (!email.revoke_sessions_on_password_reset) warnings.push('revoke_sessions_on_reset')
    if (google) {
      const provider = providers.find((item) => item.id === 'google')
      if (!provider) warnings.push('enable_google')
      else if (provider.type !== 'standard') warnings.push('use_custom_google_credentials')
      if (providers.some((item) => item.id !== 'google')) warnings.push('check_other_social_providers')
    } else if (providers.length) warnings.push('disable_social_providers')
    if (production) {
      if (!origin || !domains.some((item) => item.domain === origin)) warnings.push('trust_pilar_origin')
      if (get('config', 'email-provider', 'get').type !== 'standard') warnings.push('use_custom_smtp')
    }
    if (local.allow_localhost !== false) warnings.push('disable_localhost_on_production')
    if (
      !domains.length ||
      domains.some((item) => {
        const domain = item.domain
        return (
          !URL.canParse(domain) ||
          !domain.startsWith('https://') ||
          domain.includes('*') ||
          new URL(domain).origin !== domain
        )
      })
    )
      warnings.push('check_trusted_origins')
    return { status: warnings.length ? 'attention' : 'ok', warnings, trusted_origin_count: domains.length }
  } catch {
    return { status: 'unavailable', reason: 'check_neon_cli_access' }
  }
}

if (import.meta.main) {
  let linked = {}
  try {
    linked = JSON.parse(readFileSync('.neon', 'utf8'))
  } catch {
    // Report the missing link without exposing an invalid settings file.
  }
  const production = process.argv.includes('--production')
  const env = production ? loadEnv('production', process.cwd(), 'VITE_') : {}
  const report = checkAuth({
    ...linked,
    production,
    google: env.VITE_GOOGLE_AUTH?.trim() === 'true',
    origin: env.VITE_PILAR_ORIGIN?.trim(),
  })
  console.log(JSON.stringify(report))
  process.exitCode = { ok: 0, unavailable: 1, attention: 2 }[report.status]
}

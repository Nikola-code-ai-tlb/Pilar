import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { checkSpeech } from './check-speech.mjs'

const runtime = 'nodejs24'

export function speechEndpoint({ NEON_BRANCH_ID: branch, PILAR_AUTH_URL: auth }) {
  const match = /^https:\/\/ep-[a-z0-9-]+\.neonauth\.([a-z0-9.-]+\.neon\.tech)\/[\w-]+\/auth$/.exec(auth)
  if (!match || !/^br-[a-z0-9-]+$/.test(branch)) throw new Error('Unexpected Neon target')
  return 'https://' + branch + '-speech.compute.' + match[1] + '/'
}

export async function packageSpeech() {
  // Use the same custom bundle the tests load outside the source tree.
  const { default: config, speechRevision } = await import('../neon.ts')
  const { zipFunctionBundle } = await import('@neon/config-runtime')
  const fn = config.functions.speech
  const files = await fn.bundler(fn)
  if (!Object.keys(files).some((name) => name.endsWith('/espeak-ng.data')))
    throw new Error('Production requires bundled dictionaries')
  return { revision: speechRevision(files), zip: await zipFunctionBundle('speech', files) }
}

function checkFunction(fn, endpoint) {
  const active = fn?.active_deployment
  if (
    fn?.slug !== 'speech' ||
    new URL(fn.invocation_url).href !== endpoint ||
    !Number.isSafeInteger(active?.id) ||
    active.status !== 'completed' ||
    active.runtime !== runtime ||
    !(active.secrets ?? active.environment)?.includes('SPEECH_SECRET')
  )
    throw new Error('Unexpected speech function')
}

export async function deploySpeech(env, zip, pause = wait) {
  const endpoint = speechEndpoint(env)
  const { NEON_PROJECT_ID: project, NEON_BRANCH_ID: branch, NEON_API_KEY: key } = env
  if (!/^[a-z0-9-]+$/.test(project ?? '') || !key?.trim() || !zip?.byteLength)
    throw new Error('Missing deployment settings')
  const api =
    'https://console.neon.tech/api/v2/projects/' + project + '/branches/' + branch + '/functions/speech'
  async function request(body) {
    const response = await fetch(body ? api + '/deployments' : api, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + key },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(body ? 90000 : 15000),
    })
    if (!response.ok) throw new Error('Neon API request failed')
    return response.json()
  }

  const before = (await request()).function
  checkFunction(before, endpoint)
  if (
    !Number.isSafeInteger(before.current_deployment?.id) ||
    !['completed', 'failed'].includes(before.current_deployment.status) ||
    (before.current_deployment.status === 'completed' &&
      before.current_deployment.id !== before.active_deployment.id)
  )
    throw new Error('Speech deployment in progress')

  // Omitted settings inherit the previous successful deployment's secrets.
  // Never retry the POST on a timeout: Neon may already be building this bundle.
  const form = new FormData()
  form.append('zip', new Blob([zip], { type: 'application/zip' }), 'speech.zip')
  form.append('runtime', runtime)
  const id = (await request(form)).deployment?.id
  if (!Number.isSafeInteger(id) || id <= before.current_deployment.id)
    throw new Error('Invalid deployment receipt')
  for (let attempt = 0; attempt < 45; attempt++) {
    await pause(3000)
    const fn = (await request()).function
    const current = fn.current_deployment
    if (current?.id > id || (current?.id === id && current.status === 'failed'))
      throw new Error('Speech deployment failed or superseded')
    if (current?.id === id && current.status === 'completed' && fn.active_deployment?.id === id) {
      checkFunction(fn, endpoint)
      return
    }
  }
  throw new Error('Speech deployment timed out')
}

export async function verifySpeech(env, pause = wait) {
  const endpoint = speechEndpoint(env)
  if (!/^[a-f0-9]{64}$/.test(env.SPEECH_REVISION ?? '')) throw new Error('Missing speech revision')
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await pause(5000)
    try {
      const live = await checkSpeech(endpoint, env.SPEECH_SECRET)
      if (live === env.SPEECH_REVISION) return
    } catch {
      // The previous instance may still be draining after activation.
    }
  }
  throw new Error('Live speech verification failed')
}

if (import.meta.main) {
  const env = process.env
  const action = process.argv[2]
  try {
    const archive = join(env.RUNNER_TEMP, 'pilar-speech.zip')
    if (action === 'package') {
      const { zip, revision } = await packageSpeech()
      await writeFile(archive, zip, { flag: 'wx', mode: 0o600 })
      await appendFile(env.GITHUB_OUTPUT, 'revision=' + revision + '\n')
    } else if (action === 'check') {
      if (!/^[a-f0-9]{64}$/.test(env.SPEECH_REVISION ?? '')) throw new Error()
      const live = await checkSpeech(speechEndpoint(env), env.SPEECH_SECRET)
      const changed = live !== env.SPEECH_REVISION
      await appendFile(env.GITHUB_OUTPUT, 'changed=' + changed + '\n')
      console.log(
        changed ? 'Speech bundle changed.' : 'Live speech bundle and both recording speeds verified.',
      )
    } else if (action === 'deploy') {
      await deploySpeech(env, await readFile(archive))
      console.log('Neon activated the new speech deployment.')
    } else if (action === 'verify') {
      await verifySpeech(env)
      console.log('Live speech revision, authentication, WAVs and word timings verified at both speeds.')
    } else throw new Error()
  } catch {
    // Never log API responses, secrets or private invocation URLs to public Actions logs.
    console.error('Neon speech release failed. Check the deployment status and environment settings.')
    process.exitCode = 1
  }
}

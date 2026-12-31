import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkSpeech } from './check-speech.mjs'

// Exercise the actual ZIP outside the checkout, without access to production credentials.
const archive = join(process.env.RUNNER_TEMP, 'pilar-speech.zip')
const expected = process.env.SPEECH_REVISION
assert.match(expected, /^[a-f0-9]{64}$/)
assert.ok(!process.env.SPEECH_SECRET && !process.env.NEON_API_KEY)
const fixture = await mkdtempDisposable(join(tmpdir(), 'pilar-speech-'))
try {
  if (process.platform === 'win32') execFileSync('tar.exe', ['-xf', archive, '-C', fixture.path])
  else execFileSync('unzip', ['-q', archive, '-d', fixture.path])

  const endpoint = 'https://br-example-speech.compute.c-1.us-east-2.aws.neon.tech/'
  const secret = crypto.randomUUID()
  process.env.SPEECH_SECRET = secret
  // Route the same requests used by the live probe to the extracted function in memory.
  globalThis.fetch = (url, options) => {
    assert.equal(url, endpoint)
    return handler.fetch(new Request(url, options))
  }
  const { default: handler } = await import(pathToFileURL(join(fixture.path, 'index.mjs')).href)
  assert.equal(await checkSpeech(endpoint, secret), expected)
  console.log('Packaged speech function passed offline authentication and recording checks.')
} finally {
  await fixture.remove()
}

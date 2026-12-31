import { defineConfig } from '@neon/config/v1'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { profiles, speechVoices } from './src/languages.ts'

const engine = '@echogarden/espeak-ng-emscripten'

// Hash the actual files, including the generated voice registry and packed dictionaries.
// ZIP timestamps and credentials are deliberately excluded.
export function speechRevision(files: Record<string, Uint8Array>) {
  const entries = Object.keys(files)
    .filter((name) => name !== 'revision.mjs')
    .sort()
    .map((name) => [name, createHash('sha256').update(files[name]).digest('hex')])
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex')
}

// Keep the Emscripten runtime and its data file adjacent, as loaded by Node.
async function bundleSpeech({ source }: { source: string }) {
  const entry = resolve(source)
  const directory = dirname(entry)
  const runtime = createRequire(entry).resolve(engine)
  const asset = (name: string) => readFile(join(dirname(runtime), name))
  const names = new Set(Object.keys(speechVoices).map((code) => profiles[code].espeak))
  const code = await readFile(runtime)
  const compact = process.env.PILAR_COMPACT_SPEECH === '1'
  const data = await asset('espeak-ng.data')
  // The pinned runtime has a packed, byte-addressed file table. Zero unused
  // dictionary ranges in the in-memory copy so they deflate away without
  // changing offsets, overwriting node_modules or patching the runtime.
  const dictionary = /filename:"\/usr\/share\/espeak-ng-data\/([\w-]+)_dict",start:(\d+),end:(\d+)/g
  for (const [, name, start, end] of code.toString('utf8').matchAll(dictionary)) {
    if (!names.delete(name)) data.fill(0, Number(start), Number(end))
  }
  if (names.size) throw new Error('Missing eSpeak dictionary data for ' + [...names].join(', '))
  const packageDir = 'node_modules/' + engine + '/'
  const files = {
    'index.mjs': await readFile(entry),
    'engine.mjs': await readFile(join(directory, 'engine.mjs')),
    'synthesize.mjs': await readFile(join(directory, compact ? 'preload.mjs' : 'synthesize.mjs')),
    'voices.mjs': Buffer.from('export default ' + JSON.stringify(speechVoices)),
    [packageDir + 'package.json']: await asset('package.json'),
    [packageDir + 'COPYING']: await asset('COPYING'),
    [packageDir + 'espeak-ng.js']: code,
    ...(compact ? {} : { [packageDir + 'espeak-ng.data']: data }),
  }
  return {
    ...files,
    'revision.mjs': Buffer.from('export default ' + JSON.stringify(speechRevision(files))),
  }
}

export default defineConfig({
  auth: true,
  functions: {
    speech: {
      name: 'Pilar speech',
      source: './speech/index.mjs',
      env: { SPEECH_SECRET: { value: process.env.SPEECH_SECRET, required: true } },
      bundler: bundleSpeech,
    },
  },
})

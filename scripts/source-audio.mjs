import { writeFile } from 'node:fs/promises'
import { speakLocal } from '../local/server.mjs'
import { sourceSamples } from '../src/content/sourceSamples.ts'

const audio = {}
for (const sample of sourceSamples) {
  const tracks = {}
  for (const speed of ['native', 'slow']) {
    const text = sample.paragraphs.map((p) => p.text).join(' ')
    const { wave, starts, duration } = await speakLocal({ language: 'ru', speed, text })
    if (starts.length !== sample.words.length) throw new Error('Misaligned words')
    const url = '/audio/' + sample.id + '-' + speed + '.wav'
    await writeFile('public' + url, new Uint8Array(await wave.arrayBuffer()))
    tracks[speed] = { url, duration, starts }
  }
  audio[sample.connector_id] = tracks
}
await writeFile('src/content/sourceAudio.json', JSON.stringify(audio) + '\n')

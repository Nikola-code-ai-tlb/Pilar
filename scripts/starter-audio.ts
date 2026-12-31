// Regenerate the bundled samples with Node 24 and the same engine used on Neon.
import { writeFile } from 'node:fs/promises'
import { speak } from '../speech/engine.mjs'
import { startsFor } from '../worker/speech.ts'
import { sampleLanguages } from '../src/languages.ts'
import { starter } from '../src/starter.ts'
import type { Track, AudioTrack } from '../src/model.ts'

const data: Record<string, Record<string, AudioTrack>> = {}
for (const language of sampleLanguages.filter((code) => code !== 'ru')) {
  const lesson = starter({ target_lang: language, id: 'sample' } as Track)
  const text = lesson.paragraphs.map((p) => p.text).join(' ')
  data[language] = {}
  for (const rate of ['native', 'slow']) {
    const response = await speak(language, text, rate === 'slow')
    const duration = Number(response.headers.get('X-Duration'))
    const marks = JSON.parse(response.headers.get('X-Word-Marks')!)
    const starts = startsFor(text, marks, duration, language)
    if (
      starts.length !== lesson.words.length ||
      starts.some((s, i) => s >= duration || (i > 0 && s <= starts[i - 1]))
    )
      throw Error('Invalid word timings')
    const url = '/audio/' + language + '-' + rate + '.wav'
    await writeFile('public' + url, new Uint8Array(await response.arrayBuffer()))
    data[language][rate] = { url, duration, starts }
    console.log(language, rate, duration, starts.length)
  }
}
await writeFile('src/content/starters.json', JSON.stringify(data, null, 2) + '\n')

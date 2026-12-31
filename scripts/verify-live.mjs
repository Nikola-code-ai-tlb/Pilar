// Opt-in integration smoke test. Fetches public articles and uses a local model and local voice.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { generateLocal, speakLocal } from '../local/server.mjs'
import { formatLessonMarkdown, parseLessonMarkdown } from '../worker/markdown.ts'
import { wordMatches } from '../src/text.ts'

const examples = {
  sciencedaily: ['Science & Nature', { connector_id: 'sciencedaily' }],
  bbc: ['Technology', { connector_id: 'bbc' }],
  custom: ['Geography', { custom: { url: 'https://science.nasa.gov/moon/facts/' } }],
  gutenberg: ['Literature', { connector_id: 'gutenberg' }],
}
await mkdir('tmp/live', { recursive: true })
for (const id of process.argv.length > 2 ? process.argv.slice(2) : ['sciencedaily', 'bbc', 'custom']) {
  const [path_topic, options] = examples[id]
  const track = {
    id: 'test',
    target_lang: 'ru',
    known_langs: ['en'],
    baseline_cefr: 'A0',
    path_topic,
    goal_spec: 'Read articles in Russian',
    total_goal_days: 60,
    architectural_order: 'doric',
    cron_schedule: { minutes: 7, timezone: 'UTC', time: '19:00' },
  }
  try {
    console.log('Generating', id, new Date())
    const lesson = await generateLocal(
      { track, options, memory: { history: [], saved: [], recent: [] } },
      AbortSignal.timeout(600000),
    )
    const markdown = formatLessonMarkdown(lesson)
    await writeFile('tmp/live/' + id + '.md', markdown)
    const parsed = parseLessonMarkdown(markdown)
    assert.equal(parsed.connector_id, id)
    assert.ok(parsed.connector_source && parsed.source_title && parsed.source_url.startsWith('https://'))
    assert.equal(parsed.questions.length, 3)
    assert.ok(parsed.paragraphs.length >= 2)
    const text = parsed.paragraphs.map((p) => p.text).join(' ')
    assert.deepEqual(
      parsed.words.map((w) => w.word_surface),
      wordMatches(text, track.target_lang).map((w) => w.text),
    )
    assert.ok(
      parsed.words.every(
        (w, i) =>
          w.lemma && parsed.word_translations.en[i] && parsed.sentence_translations.en[w.source_sentence],
      ),
    )
    for (const speed of ['native', 'slow']) {
      const { starts, duration } = await speakLocal({ language: 'ru', text, speed })
      assert.equal(starts.length, parsed.words.length)
      assert.ok(starts.every((v, i) => (i === 0 ? v >= 0 : starts[i - 1] < v && v < duration)))
    }
    console.log(
      'Passed',
      id,
      parsed.source_title,
      parsed.source_url,
      parsed.title,
      parsed.words.length,
      'words',
      new Date(),
    )
  } catch (error) {
    console.error(id, error)
    process.exitCode = 1
  }
}

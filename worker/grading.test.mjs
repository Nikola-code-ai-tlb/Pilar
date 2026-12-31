import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gradePractice } from './grading.ts'

const track = { target_lang: 'ru', known_langs: ['de', 'en'], goal_spec: 'Private goal' }
const lesson = {
  cefr: 'A2',
  paragraphs: [{ text: 'Я живу в Берлине.' }],
  prompt: 'Where do you live?',
  bridges: [{ body: 'Use в with the prepositional case.' }],
  questions: [
    { question: 'Where?', options: ['Paris', 'Berlin'], answer: 1, concept: 'location' },
    { question: 'Who?', options: ['I', 'we'], answer: 0, concept: 'person' },
    { question: 'Which verb?', options: ['живу', 'еду'], answer: 0, concept: 'verb' },
  ],
  source_url: 'https://private.example.org',
}
const entry = {
  answers: [0, 0, 0],
  writing: 'Я живу в Берлин.',
  comprehension_score: 2,
  shadowed: true,
  lesson_id: 'private-id',
}
const reading = 'READING | 2 | „в Берлине“ zeigt den Ort.'
const result = [
  reading,
  'WRITING | 2 | 2 | 1 | Nutze nach „в“ hier den Präpositiv.',
  'REVISION | Я живу в Берлине.',
].join('\n')
const run = (text, writing = entry.writing) =>
  gradePractice({ run: async () => ({ response: text }) }, track, lesson, { ...entry, writing })

test('a practice review grades both sections and only sends relevant lesson data', async () => {
  const calls = []
  const review = await gradePractice(
    {
      run: async (_, input) => {
        calls.push(input.messages)
        return { message: { content: result } }
      },
    },
    track,
    lesson,
    entry,
  )
  assert.equal(calls.length, 1)
  const [system, user] = calls[0]
  assert.match(system.content, /German/)
  assert.match(system.content, /Russian/)
  assert.match(system.content, /A2/)
  assert.doesNotMatch(user.content, /private|shadowed/i)
  const data = JSON.parse(user.content)
  assert.equal(data.writing, entry.writing)
  assert.equal(data.questions[0].selected, 'Paris')
  assert.equal(data.questions[0].correct, 'Berlin')
  assert.deepEqual(review, {
    reading: '„в Берлине“ zeigt den Ort.',
    writing: {
      task: 2,
      clarity: 2,
      grammar: 1,
      feedback: 'Nutze nach „в“ hier den Präpositiv.',
      revision: 'Я живу в Берлине.',
    },
  })
  assert.deepEqual(await run(result.replace('REVISION | ', '')), review)
})

test('empty writing is skipped and receives no invented score', async () => {
  assert.deepEqual(await run(reading, '  '), { reading: '„в Берлине“ zeigt den Ort.' })
  assert.deepEqual(await run(result, ''), { issue: 'unavailable' })
})

test('disagreements with the key, malformed feedback and model outages never invent grades', async () => {
  for (const text of [
    result.replace('READING | 2', 'READING | 3'),
    result.replace('2 | 2', '3 | 2'),
    result.replace('Я', '\0'),
    result.replace('Я', '\ud800'),
    reading,
    'Grade: A',
    '',
  ])
    assert.deepEqual(await run(text), { issue: 'unavailable' })
  const ai = {
    run: async () => {
      throw new Error('PRIVATE')
    },
  }
  assert.deepEqual(await gradePractice(ai, track, lesson, entry), { issue: 'unavailable' })
  const stalled = { run: () => new Promise(() => {}) }
  assert.deepEqual(await gradePractice(stalled, track, lesson, entry, 5), { issue: 'unavailable' })
})

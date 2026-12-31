import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isCopiedTranslation } from '../src/translationQuality.ts'
import { compose, translateLesson } from './curriculum.ts'
import { parseDraft, splitWords } from './markdown.ts'

const es = ['Elena ganó la final de tenis.', 'El partido duró casi una hora.', 'La pista era de arcilla.']
const en = ['Elena won the tennis final.', 'The match lasted almost an hour.', 'The court was clay.']
const fr = [
  'Elena a gagné la finale de tennis.',
  'Le match a duré presque une heure.',
  'Le court était en terre battue.',
]
const track = {
  id: crypto.randomUUID(),
  target_lang: 'es',
  known_langs: ['en', 'fr'],
  baseline_cefr: 'A2',
  total_goal_days: 1,
  goal_spec: 'Read an A2 match report.',
  cron_schedule: { minutes: 3 },
}
const draft = `===TITLE===
El partido de tenis | The tennis match
===PASSAGE===
${es[0]} | ${en[0]} | Elena
${es[1]} ${es[2]} | ${en[1]} ${en[2]} | El partido
===BRIDGES===
Grammar | Ganó is past tense.
Vocabulary | Pista means court.
===COMPREHENSION_CHECK===
¿Quién ganó la final? | Elena | Marta | Julia | A | Elena won the match. | name
¿Cuánto duró el partido? | Dos horas | Casi una hora | Tres horas | B | Almost one hour. | time
¿Qué tiempo indica ganó? | Futuro | Presente | Pasado | C | Ganó is in the past. | past tense
===SHADOW===
${es[0]}
===PROMPT===
Write a match report.`
const reading = parseDraft(draft)
const saved = { ...reading, words: splitWords(reading, 'es') }
const fresh = (model) =>
  compose(
    model,
    track,
    { history: [], saved: [], recent: [] },
    {},
    {
      connector_id: 'custom',
      rawText: 'Private opening detail. ' + en.join(' '),
      sourceName: 'Pasted text',
      sourceUrl: '',
      title: 'Tennis',
    },
  )

function modelWith({ primary = en, secondary = fr, repair, passage = draft } = {}) {
  const repairs = []
  return {
    repairs,
    async run(_name, { messages }) {
      const data = JSON.parse(messages[1].content)
      if (data.article) return passage
      if (!data.tokens) {
        repairs.push({ ...data, instruction: messages[0].content })
        return repair?.(data, repairs.length) ?? data.template
      }
      const english = data.language === 'en'
      const translations = english ? primary : secondary
      return [
        '===KEY_GLOSSARY===',
        ...data.tokens.map(([i, word]) =>
          english ? `${i} | ${word} | ${word} | literal | gloss | note` : `${i} | ${word} | sens ${i}`,
        ),
        '===SENTENCE_TRANSLATIONS===',
        ...data.sentences.map(([id, original]) => `${id} | ${translations[id] ?? original}`),
      ].join('\n')
    },
  }
}

test('the copy check is conservative about names, numbers, short expressions and language variants', () => {
  for (const line of [
    'Real Madrid Club de Fútbol.',
    'Universidad de la República',
    'Elena',
    'Paris 2026!',
    '6–4',
    'Bravo!',
  ])
    assert.equal(isCopiedTranslation(line, line, 'es', 'fr'), false)
  assert.equal(isCopiedTranslation(es[0], en[0], 'es', 'en'), false)
  assert.equal(isCopiedTranslation(es[0], es[0], 'es-ES', 'es-MX'), false)
  assert.equal(isCopiedTranslation(es[0], '« ELENA  GANÓ la final de tenis! »', 'es', 'fr'), true)
  assert.equal(
    isCopiedTranslation(
      'Ahora entrena en España con su familia.',
      'Ahora entrena en España con su familia.',
      'es',
      'fr',
    ),
    true,
  )
})

test('new lessons repair only copied rows, preserve other data and drop misleading optional titles', async () => {
  const model = modelWith({
    secondary: [fr[0], es[1], es[2]],
    repair: (_, attempt) =>
      attempt === 1
        ? `===SENTENCE_TRANSLATIONS===\n0 | stray\n1 | ${fr[1]}\n2 | ${es[2]}`
        : `===SENTENCE_TRANSLATIONS===\n2 | ${fr[2]}`,
  })
  const lesson = await fresh(model)
  assert.deepEqual(
    model.repairs.map((call) => call.sentences),
    [
      [
        [1, es[1]],
        [2, es[2]],
      ],
      [[2, es[2]]],
    ],
  )
  assert.equal(model.repairs[0].title, reading.title)
  assert.match(model.repairs[0].instruction, /French/)
  assert.doesNotMatch(JSON.stringify(model.repairs), /Private opening detail/)
  assert.equal(lesson.title_translations?.fr, undefined)
  assert.deepEqual(
    es.map((line) => lesson.sentence_translations.fr[line]),
    fr,
  )
  assert.deepEqual(
    es.map((line) => lesson.sentence_translations.en[line]),
    en,
  )
  assert.equal(lesson.word_translations.fr.at(-1), 'sens ' + (lesson.words.length - 1))
})

test('unresolved copied secondary rows are omitted from new lessons, never saved as a new complete language', async () => {
  const model = modelWith({
    secondary: [fr[0], es[1], fr[2]],
    repair: () => {
      throw new Error('offline')
    },
  })
  const lesson = await fresh(model)
  assert.equal(model.repairs.length, 2)
  assert.deepEqual(lesson.sentence_translations.fr, { [es[0]]: fr[0], [es[2]]: fr[2] })
  assert.equal(lesson.word_translations.fr.length, lesson.words.length)
  await assert.rejects(translateLesson(model, saved, track, 'fr'), /missing_sentence_translation/)
})

test('saved lessons can add a repaired comparison without changing the original words', async () => {
  const model = modelWith({
    secondary: [fr[0], fr[1], es[2]],
    repair: () => `===SENTENCE_TRANSLATIONS===\n2 | ${fr[2]}`,
  })
  const original = structuredClone(saved)
  const added = await translateLesson(model, saved, track, 'fr')
  assert.deepEqual(saved, original)
  assert.equal(model.repairs.length, 1)
  assert.deepEqual(model.repairs[0].sentences, [[2, es[2]]])
  assert.deepEqual(
    es.map((line) => added.sentence_translations.fr[line]),
    fr,
  )
})

test('aligned draft translations back up primary sentence rows and vice versa', async () => {
  const model = modelWith({
    primary: [es[0], en[1], en[2]],
    passage: draft.replace(en[2], es[2]),
  })
  const lesson = await fresh(model)
  assert.deepEqual(model.repairs, [])
  assert.equal(lesson.sentence_translations.en[es[0]], en[0])
  assert.equal(lesson.paragraphs[1].translation, en[1] + ' ' + en[2])
})

test('repairing an archived comparison keeps its title, word positions and good sentence rows', async () => {
  const old = {
    ...saved,
    sentence_translations: { fr: { [es[0]]: fr[0], [es[2]]: es[2] } },
    word_translations: { fr: saved.words.map((_, i) => 'private gloss ' + i) },
    title_translations: { fr: 'Le match de tennis' },
  }
  const original = structuredClone(old)
  const requests = []
  const result = await translateLesson(
    {
      async run(_name, { messages }) {
        requests.push(JSON.parse(messages[1].content))
        return `===SENTENCE_TRANSLATIONS===\n1 | ${fr[1]}\n2 | ${fr[2]}`
      },
    },
    old,
    track,
    'fr',
  )
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].sentences, [
    [1, es[1]],
    [2, es[2]],
  ])
  assert.ok(!requests[0].tokens)
  assert.doesNotMatch(JSON.stringify(requests), /private gloss/)
  assert.deepEqual(old, original)
  assert.deepEqual(result.title_translations, old.title_translations)
  assert.deepEqual(result.word_translations, old.word_translations)
  assert.deepEqual(
    es.map((line) => result.sentence_translations.fr[line]),
    fr,
  )
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { profiles, variantFor } from '../src/languages.ts'
import { calibrate, compose } from './curriculum.ts'
import { formatLessonMarkdown, parseGlossary, parseLessonMarkdown, splitWords } from './markdown.ts'
import { contentIssues } from './quality.ts'

const memory = { recent: [], history: [], saved: [] }
const source = {
  connector_id: 'custom',
  title: 'Reading',
  sourceName: 'Custom text',
  sourceUrl: '',
  publishedAt: null,
  rawText: 'We read in the library today. We see our friends tomorrow.',
}
const track = {
  id: 'track',
  target_lang: 'zh',
  known_langs: ['en', 'fr'],
  baseline_cefr: 'A0',
  total_goal_days: 60,
  cron_schedule: { minutes: 12 },
  goal_spec: 'Read about cities',
}

function passage(first, second, answer) {
  return `===TITLE===
Reading | A reading
===PASSAGE===
${first} | We read today. | One.
${second} | We meet tomorrow. | Two.
===BRIDGES===
Grammar | Grammar note.
Vocabulary | Vocabulary note.
===COMPREHENSION_CHECK===
Where? | ${answer} | Paris | Rome | A | The library. | Place
When? | Today | Tomorrow | Yesterday | B | Tomorrow. | Time
Which word? | Noun | Verb | Adjective | A | A noun. | Nouns
===SHADOW===
${first}
===PROMPT===
Write a sentence.`
}

function tutor(draft, readings = {}) {
  const calls = []
  return {
    calls,
    async run(_, { messages: [system, user] }) {
      const data = JSON.parse(user.content)
      calls.push({ instruction: system.content, data })
      if (data.article) return draft
      return [
        '===KEY_GLOSSARY===',
        ...data.tokens.map(([id, word]) =>
          [
            id,
            word,
            ...(data.language !== 'fr'
              ? [word, 'literal', 'sense ' + word, 'grammar', readings[word] || '-']
              : ['sens ' + word]),
          ].join(' | '),
        ),
        '===SENTENCE_TRANSLATIONS===',
        ...data.sentences.map(([id]) => id + ' | Translation ' + id),
      ].join('\n')
    },
  }
}

for (const [lang, p1, p2, word, reading] of [
  ['zh', '今天我在北京读书。', '明天他去上海看朋友。', '北京', 'Běijīng'],
  ['ja', '東京で本を読みます。', '明日は学校へ行きます。', '東京', 'とうきょう'],
]) {
  test(
    lang + ' preserves continuous text and aligns words, readings, translations and cloze answers',
    async () => {
      const ai = tutor(passage(p1, p2, word), { [word]: reading })
      const lesson = await compose(ai, { ...track, target_lang: lang }, memory, {}, source)
      assert.equal(ai.calls.length, 3)
      assert.doesNotMatch(ai.calls[0].instruction, /Separate words with spaces/)
      assert.equal(lesson.questions[0].question, 'Where?')
      assert.deepEqual(
        lesson.paragraphs.map((p) => p.text),
        [p1, p2],
      )
      assert.ok(lesson.words.length >= 8)
      const index = lesson.words.findIndex((w) => w.word_surface === word)
      assert.equal(lesson.words[index].reading, reading)
      assert.equal(lesson.words[index].cloze_sentence, p1.replace(word, '____'))
      assert.equal(lesson.word_translations.fr[index], 'sens ' + word)
      assert.equal(lesson.sentence_translations.fr[p2], 'Translation 1')
      assert.deepEqual(parseLessonMarkdown(formatLessonMarkdown(lesson)).words, lesson.words)
    },
  )
}

test('reading annotations keep the original letters and reject changing or placeholder data', () => {
  for (const [lang, word, good, wrong] of [
    ['ru', 'домой', 'домо́й', ['дома́', 'до́мо́й', 'д́омой', 'domoy']],
    ['uk', 'Україна', 'Украї́на', ['Украі́на', 'Укра́ї́на', 'Україн́а', 'Ukraine']],
    ['ar', 'كتاب', 'كِتَاب', ['كَاتِب', 'kitaab', 'َكتاب']],
    ['ja', '読む', 'よむ', ['読む', 'yomu', 'じ ぶん', 'yǒu', 'ー']],
    ['zh', '中国', 'Zhōngguó', ['じゅう', 'Chinese', '中国']],
  ]) {
    function read(value) {
      const row = ['0', word, word, 'literal', 'meaning', 'grammar', value].join(' | ')
      return parseGlossary('===KEY_GLOSSARY===\n' + row, [{ word_surface: word }], [0], [], lang).words.get(0)
    }
    assert.equal(read(good).reading, good)
    for (const value of ['?', '-', '', ...wrong]) {
      assert.equal(read(value).reading, undefined)
      assert.equal(read(value).morphology_note, 'grammar')
    }
  }
})

test('older Markdown with one unbroken Chinese token keeps the exact gloss and cannot drift', () => {
  const text = '我们今天一起去上学。'
  const old =
    '===PASSAGE===\n' +
    text +
    ' | We go to school together today.\n===KEY_GLOSSARY===\n0 | 我们今天一起去上学 | 学 | study | school | noun'
  assert.ok(splitWords({ paragraphs: [{ text }] }, 'zh').length > 1)
  const lesson = parseLessonMarkdown(old)
  assert.equal(lesson.words.length, 1)
  assert.equal(lesson.words[0].cloze_sentence, '____。')
  assert.throws(() => parseLessonMarkdown(old.replace('0 | 我们', '0 | 你们')), /incomplete_glossary/)
  assert.throws(() => parseLessonMarkdown(old + '\n1 | 去 | 去 | go | go | verb'), /incomplete_glossary/)
})

test('the selected regional variety and profile shape target text and word guidance', async () => {
  const ai = tutor(
    passage('Hoy leemos en la biblioteca.', 'Mañana veremos a nuestros amigos.', 'la biblioteca'),
  )
  await compose(ai, { ...track, target_lang: 'es', language_variant: 'es-MX' }, memory, {}, source)
  for (const call of ai.calls) assert.ok(call.instruction.includes(variantFor('es', 'es-MX').instruction))
  assert.ok(ai.calls[0].instruction.includes(profiles.es.pronunciation))
  assert.ok(ai.calls[1].instruction.includes(profiles.es.grammar))
  assert.ok(!ai.calls[2].instruction.includes(profiles.es.grammar))
})

test('every live language carries its teaching guidance into drafts and primary glossary rows', async () => {
  const samples = {
    ar: 'اليوم نقرأ في المكتبة. غدا نلتقي مع أصدقائنا.',
    de: 'Heute lesen wir in der Bibliothek. Morgen treffen wir unsere Freunde.',
    el: 'Σήμερα διαβάζουμε στη βιβλιοθήκη. Αύριο θα δούμε τους φίλους μας.',
    en: 'We read in the library today. We see our friends tomorrow.',
    es: 'Hoy leemos en la biblioteca. Mañana veremos a nuestros amigos.',
    fr: 'Nous lisons à la bibliothèque. Demain nous verrons nos amis.',
    hi: 'आज हम पुस्तकालय में पढ़ते हैं। कल हम दोस्तों से मिलेंगे।',
    it: 'Oggi leggiamo in biblioteca. Domani vedremo i nostri amici.',
    ja: '今日は図書館で本を読みます。明日は友達に会います。',
    ko: '오늘 우리는 도서관에서 책을 읽어요. 내일 우리는 친구들을 만나요.',
    nl: 'Vandaag lezen we in de bibliotheek. Morgen zien we onze vrienden.',
    pl: 'Dziś czytamy w bibliotece. Jutro spotkamy się z przyjaciółmi.',
    pt: 'Hoje lemos na biblioteca. Amanhã vamos encontrar nossos amigos.',
    ru: 'Сегодня мы читаем в библиотеке. Завтра мы увидим друзей.',
    sr: 'Данас читамо у библиотеци. Сутра се видимо са пријатељима.',
    tr: 'Bugün biz kütüphanede kitap okuyoruz. Yarın arkadaşlarımızla buluşacağız.',
    uk: 'Сьогодні ми читаємо в бібліотеці. Завтра ми побачимо друзів.',
    zh: '今天我们在图书馆读书。明天我们和朋友见面。',
  }
  for (const [lang, line] of Object.entries(samples)) {
    const [first, second] = line.split(/(?<=[.।。])\s*/u)
    const ai = tutor(passage(first, second, first))
    const known_langs = [lang === 'en' ? 'de' : 'en']
    const lesson = await compose(ai, { ...track, known_langs, target_lang: lang }, memory, {}, source)
    const profile = profiles[lang]
    assert.equal(ai.calls.length, 2, lang)
    assert.ok(ai.calls[0].instruction.includes(profile.pronunciation), lang)
    assert.ok(ai.calls[0].instruction.includes(profile.focus), lang)
    assert.ok(ai.calls[1].instruction.includes(profile.grammar), lang)
    assert.equal(ai.calls[1].instruction.includes('seventh column'), !!profile.reading, lang)
    if (profile.reading) {
      const row = ai.calls[1].instruction.split('===KEY_GLOSSARY===\n').at(-1).split('\n')[0]
      const example = row.split(' | ')
      assert.equal(example.length, 7, lang)
      assert.ok(example.at(-1) && example.at(-1) !== '-', lang)
    }
    for (const w of lesson.words)
      assert.equal(w.cloze_sentence.replace('____', w.word_surface), w.source_sentence)
  }
})

test('wrong scripts are retried before annotation and never published', async () => {
  const ai = tutor(passage('Danas čitamo u biblioteci.', 'Sutra se vidimo sa prijateljima.', 'u biblioteci'))
  await assert.rejects(compose(ai, { ...track, target_lang: 'sr' }, memory, {}, source), /invalid_draft/)
  assert.equal(ai.calls.length, 2)
  assert.match(ai.calls[1].data.issues.join(' '), /Cyrillic/)
})

test('optional vowel and stress marks stay in readings without changing the canonical passage or cloze', async () => {
  for (const [lang, marked, plain, first, second] of [
    ['ru', 'го́род', 'город', 'Мы увидели маленький го́род.', 'Потом мы гуляли в парке.'],
    ['uk', 'Украї́ни', 'України', 'Ми побачили столицю Украї́ни.', 'Потім ми гуляли в парку.'],
    ['ar', 'كِتَاب', 'كتاب', 'هذا كِتَاب في المكتبة.', 'نحن نقرأ في المكتبة اليوم.'],
  ]) {
    const ai = tutor(passage(first, second, marked))
    const lesson = await compose(ai, { ...track, target_lang: lang }, memory, {}, source)
    assert.equal(lesson.shadow, first.replace(marked, plain))
    const word = lesson.words.find((w) => w.word_surface === plain)
    assert.equal(word.reading, marked)
    assert.equal(word.source_sentence, lesson.shadow)
    assert.equal(word.cloze_sentence.replace('____', plain), lesson.shadow)
    assert.deepEqual(parseLessonMarkdown(formatLessonMarkdown(lesson)).words, lesson.words)
    assert.equal(ai.calls.length, 3)
  }
})

test('Turkish dotted and dotless I retain their distinct meanings in review and quizzes', () => {
  const saved = ['ISI', 'İSİM'].map((word_surface) => ({ word_surface, mastery_status: 'new' }))
  const plan = calibrate({ ...track, target_lang: 'tr' }, { ...memory, saved })
  assert.deepEqual(plan.recycle, ['ısı', 'isim'])
  const questions = [
    { question: 'Hangisi?', options: ['ISIR', 'ısır', 'isim'], concept: 'verb', explanation: 'The verb.' },
  ]
  assert.ok(contentIssues({ title: '', translation: '', paragraphs: [], questions }, '', 'tr').length)
})

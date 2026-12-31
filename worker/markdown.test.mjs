import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wordPattern } from '../src/model.ts'
import { compose } from './curriculum.ts'
import { contentIssues, quizEvidenceIssues, reviewIssues } from './quality.ts'
import {
  formatLessonMarkdown,
  parseDraft,
  parseGlossary,
  parseLessonMarkdown,
  splitWords,
} from './markdown.ts'

const source = {
  title: 'Een | twee \\ drie',
  sourceName: 'Custom text',
  sourceUrl: '',
  connector_id: 'custom',
  publishedAt: null,
  rawText: 'A quiet town. It was quiet in the morning. In the evening we could hear music.',
}
const track = {
  id: crypto.randomUUID(),
  target_lang: 'ru',
  known_langs: ['en', 'de'],
  baseline_cefr: 'A2',
  total_goal_days: 60,
  goal_spec: 'Read about cities.',
  cron_schedule: { minutes: 12 },
}
const draft = `Here is your lesson.
### **Title**
Город | City
=== SOURCE META ===
bbc | Made up | Untrusted | https://untrusted.invalid | yesterday
===PASSAGE===
| Target | Translation | Pronunciation |
|---|---|---|
| В городе тихо. Тихо, тихо! | It's quiet in town. Quiet, quiet! | V gorode tikho. Tikho, tikho! |
- Вечером мы слышим музыку. | In the evening we hear music. | Vecherom my slyshim muzyku.
### Grammar Bridges
1. В городе | Russian uses the prepositional case after в for locations.
2. Вечером | Time in the instrumental case can replace a phrase in English.
===EXERCISES===
| Question | A | B | C | Correct | Explanation | Concept |
| Где мы? | В городе | Дома | В лесу | A | The town. | Location |
| Когда уже не тихо? | Днём | Утром | Вечером | C | We can hear music. | Sound |
| Что мы слышим? | Тишину | Музыку | Слова | B | Music is the object. | Case |
===SHADOWING===
Вечером мы слышим музыку.
===PROMPT===
Write about your city.`

test('Markdown accepts fenced tables, heading variants, lists and indexed responses', () => {
  const lesson = parseDraft('```markdown\n' + draft.replaceAll('\n', '\r\n') + '\n```')
  assert.equal(lesson.title, 'Город')
  assert.equal(lesson.paragraphs.length, 2)
  assert.deepEqual(
    lesson.questions.map((q) => q.answer),
    [0, 2, 1],
  )
  assert.equal(lesson.bridges[0].title, 'В городе')
  assert.equal(lesson.prompt, 'Write about your city.')
  assert.equal(lesson.shadow, 'Вечером мы слышим музыку.')
})

test('only a complete alternate title pair before source metadata is recoverable', () => {
  const parse = (header) => parseDraft(header + '\n===SOURCE_META===\nNASA')
  const result = parse('===Луна: факты===\r\nMoon facts |')
  assert.equal(result.title, 'Луна: факты')
  assert.equal(result.translation, 'Moon facts')
  assert.equal(parse('===Луна: факты===').title, '')
  assert.equal(parse('===PASSAGE===\nMoon facts').title, '')
  assert.equal(parse('===Луна: факты===\nMoon | facts').title, '')
})

test('quiz answer labels must agree with the choice, including answers beginning with "A"', () => {
  const parse = (answer) =>
    parseDraft(draft.replace('В городе | Дома | В лесу | A', 'At home | A dog | A cat | ' + answer))
      .questions[0].answer
  assert.equal(parse('A dog'), 1)
  assert.equal(parse('B) A dog'), 1)
  assert.equal(parse('Answer: 3'), 2)
  assert.equal(parse('Ａ'), 0)
  assert.equal(parse('0'), -1)
  assert.equal(parse('A) A cat'), -1)
  assert.equal(parse('C: something else'), -1)
})

test('duplicate choices and questions, missing fields and shifted answer columns fail before any review', async () => {
  const article = { ...source, sourceUrl: 'https://example.org/story' }
  const memory = { recent: [], saved: [], history: [] }
  for (const invalid of [
    draft.replace('Дома', 'B) «В ГОРОДЕ!»'),
    draft.replace('Когда уже не тихо?', 'ГДЕ МЫ？'),
    draft.replace('We can hear music.', '?'),
    draft.replace('В лесу | A', 'В лесу | extra | A'),
    draft.replace('В лесу | A', 'В лесу | 0'),
  ]) {
    let drafts = 0
    const ai = {
      async run(_, { messages }) {
        const data = JSON.parse(messages[1].content)
        assert.ok(data.article)
        if (drafts++) assert.ok(data.issues.length)
        return invalid
      },
    }
    await assert.rejects(compose(ai, track, memory, {}, article), /invalid_draft/)
    assert.equal(drafts, 2)
  }
})

test('source years survive changes of script, excluding intentional quiz distractors', () => {
  const lesson = parseDraft(draft)
  const article = 'The town in 1947.'
  lesson.title = 'عام ١٩٤٧'
  lesson.translation = '१९४७'
  lesson.paragraphs[0].text += ' １９４７年。'
  lesson.questions[0].options[2] = '1948'
  assert.deepEqual(contentIssues(lesson, article), [])
  lesson.paragraphs[0].translation += ' It was 1948.'
  assert.match(contentIssues(lesson, article)[0], /years/)
})

test('dropping a limiting word or repeating a correct answer as a question is flagged', () => {
  const lesson = parseDraft(draft)
  lesson.paragraphs[0].translation = 'It is the only satellite.'
  const original = 'This is the only natural satellite.'
  assert.match(contentIssues(lesson, original)[0], /only natural satellite/)
  lesson.paragraphs[0].translation = original
  assert.deepEqual(contentIssues(lesson, original), [])
  lesson.questions[2].question = lesson.questions[2].options[lesson.questions[2].answer]
  assert.match(quizEvidenceIssues(lesson)[0], /repeating/)
})

test('localized labels require a full ordered set of options', () => {
  const localized = draft.replace('Днём | Утром | Вечером | C', 'А. Днём | Б. Утром | В. Вечером | В')
  assert.deepEqual(parseDraft(localized).questions, parseDraft(draft).questions)
  assert.equal(parseDraft(localized.replace('А. Днём', 'Б. Днём')).questions[1].answer, -1)
})

test('the correct quote must come from the reading and the grammar label must be filled in', () => {
  const lesson = parseDraft(draft)
  const q = lesson.questions[2]
  q.options[q.answer] = '“only see one side of the Moon”'
  assert.match(quizEvidenceIssues(lesson)[0], /actual passage/)
  q.options[q.answer] = '«Мы слышим музыку»'
  assert.deepEqual(quizEvidenceIssues(lesson), [])
  q.concept = 'Name of grammar topic'
  assert.match(quizEvidenceIssues(lesson)[0], /specific grammar/)
})

test('quiz dates must appear in the adapted text even if they are in the article', () => {
  const lesson = parseDraft(draft)
  const q = lesson.questions[1]
  q.options[(q.answer + 1) % 3] = '1958'
  assert.deepEqual(quizEvidenceIssues(lesson), [])
  for (const key of ['question', 'explanation']) {
    const initial = q[key]
    q[key] += ' In 1959.'
    assert.match(quizEvidenceIssues(lesson)[0], /Question 2/)
    q[key] = initial
  }
  q.options[q.answer] = '1959'
  lesson.paragraphs[0].translation += ' In 1959.'
  assert.match(quizEvidenceIssues(lesson)[0], /Question 2/)
  lesson.paragraphs[0].text += ' ١٩٥٩.'
  assert.deepEqual(quizEvidenceIssues(lesson), [])
})

const review =
  'P1 | It was quiet in the morning.\nP2 | In the evening we could hear music.\nQ1 | A\nQ2 | C\nQ3 | B'

test('review needs source excerpts and an independent, unique answer for every question', () => {
  const lesson = parseDraft(draft)
  const check = (report) => reviewIssues(lesson, source.rawText, report).issues
  assert.deepEqual(check(review), [])
  assert.deepEqual(
    check(review.replace('It was quiet', '“IT was quiet').replace('morning.', 'morning.”')),
    [],
  )
  for (const invalid of [
    review.replace('It was quiet in the morning.', 'UNSUPPORTED'),
    review.replace('It was quiet in the morning.', lesson.paragraphs[0].text),
    review.replace('morning', 'spring'),
    review.replace('Q1 | A', 'Q1 | B'),
    review.replace('Q2 | C', 'Q2 | UNSUPPORTED'),
    review.replace('Q3 | B', 'Q3 | A or B'),
    review.replace('Q3 | B', ''),
    review + '\nQ3 | B',
    review + '\nApproved',
    '',
  ])
    assert.ok(check(invalid).length)
})

test('a source review retries unsupported relationships and explanations before paying for annotations', async () => {
  const article = { ...source, connector_id: 'acropolis', sourceUrl: 'https://example.org/story' }
  const memory = { recent: [], saved: [], history: [] }
  let drafts = 0
  let reviews = 0
  let batches = 0
  const model = {
    async run(_, { messages, max_tokens }) {
      const data = JSON.parse(messages[1].content)
      if (data.article) {
        if (!drafts++)
          return draft
            .replace("It's quiet in town.", 'The entire town is inside a museum.')
            .replace('We can hear music.', 'The festival explains the music.')
        assert.match(data.issues[0], /paragraph 1/)
        assert.match(data.issues[1], /question 2/)
        assert.ok(!JSON.stringify(data).includes('UNSUPPORTED'))
        return draft
      }
      if (data.sourceText) {
        assert.equal(max_tokens, 256)
        assert.equal(data.sourceText, article.rawText)
        assert.ok(!data.quiz.some((q) => 'answer' in q))
        assert.ok(!('goal' in data || 'plan' in data))
        if (!reviews++) {
          assert.match(data.passage[0].translation, /museum/)
          assert.match(data.quiz[1].explanation, /festival/)
          return review
            .replace('It was quiet in the morning.', 'UNSUPPORTED')
            .replace('Q2 | C', 'Q2 | UNSUPPORTED')
        }
        return review
      }
      batches++
      assert.equal(reviews, 2)
      return [
        '===KEY_GLOSSARY===',
        ...data.tokens.map(([i, word]) => [i, word, word, 'lit', 'meaning', 'grammar'].join(' | ')),
        '===SENTENCE_TRANSLATIONS===',
        ...data.sentences.map(([id]) => id + ' | Translation ' + id),
      ].join('\n')
    },
  }
  const lesson = await compose(model, { ...track, known_langs: ['en'] }, memory, {}, article)
  assert.deepEqual([drafts, reviews, batches], [2, 2, 1])
  assert.doesNotMatch(JSON.stringify(lesson), /museum|festival|quiet in the morning|UNSUPPORTED/)
})

test('beginner practice can replace a rejected quiz only with two reviewed sentences and verified word lookups', async () => {
  const article = { ...source, sourceUrl: 'https://example.org/story' }
  const beginner = { ...track, known_langs: ['en'], baseline_cefr: 'A0' }
  const memory = { recent: [], saved: [], history: [] }
  for (const state of ['grounded', 'unsupported', 'revoked', 'ambiguous']) {
    let reviews = 0
    let batches = 0
    const ai = {
      async run(_, { messages }) {
        const data = JSON.parse(messages[1].content)
        if (data.article) return draft
        if (data.sourceText) {
          reviews++
          if (state === 'unsupported' || (state === 'revoked' && reviews === 2))
            return review.replace('It was quiet in the morning.', 'UNSUPPORTED')
          return review.replace('Q2 | C', 'Q2 | UNSUPPORTED')
        }
        if (data.passage) return state === 'revoked' ? draft : 'missing quiz'
        batches++
        return [
          '===KEY_GLOSSARY===',
          ...data.tokens.map(([i, word]) =>
            [i, word, word, 'literal', state === 'ambiguous' ? 'same' : 'meaning ' + word, 'grammar'].join(
              ' | ',
            ),
          ),
          '===SENTENCE_TRANSLATIONS===',
          ...data.sentences.map(([i]) => i + ' | translation ' + i),
        ].join('\n')
      },
    }
    const composed = compose(ai, beginner, memory, {}, article)
    if (state !== 'grounded') {
      await assert.rejects(composed, /invalid_draft/)
      assert.equal(batches, state === 'ambiguous' ? 1 : 0)
      continue
    }
    const lesson = await composed
    assert.equal(lesson.questions.length, 3)
    for (const [i, q] of lesson.questions.entries()) {
      assert.equal(new Set(q.options).size, 3)
      if (i === 1)
        assert.ok(
          lesson.words.some(
            (w) =>
              q.question.includes('«' + w.word_surface + '»') &&
              q.options[q.answer] === w.contextual_translation,
          ),
        )
      else
        assert.ok(
          lesson.words.some((w) => w.source_sentence === q.question.replace('____', q.options[q.answer])),
        )
    }
  }
})

test('a grounded passage gets one quiz-only retry and full review before release', async () => {
  const article = { ...source, sourceUrl: 'https://example.org/story' }
  const passage = parseDraft(draft).paragraphs.map((p) => p.text)
  const memory = { recent: [], saved: [], history: [] }
  for (const accepted of [true, false]) {
    const calls = []
    const model = {
      async run(_, { messages, max_tokens }) {
        const data = JSON.parse(messages[1].content)
        if (data.article) {
          calls.push('draft')
          return draft.replace('Когда уже не тихо?', 'Does the source mention a festival?')
        }
        if (data.sourceText) {
          calls.push('review')
          assert.deepEqual(
            data.passage.map((p) => p.text),
            passage,
          )
          assert.equal(data.sourceText, source.rawText)
          if (calls.length === 2) {
            assert.match(data.quiz[1].question, /festival/)
            return review.replace('Q2 | C', 'Q2 | UNSUPPORTED')
          }
          assert.doesNotMatch(data.quiz[1].question, /festival/)
          return accepted ? review : review.replace('Q2 | C', 'Q2 | B')
        }
        if (data.passage) {
          calls.push('quiz')
          assert.equal(max_tokens, 768)
          assert.deepEqual(data, { passage })
          if (accepted) return draft.split('===EXERCISES===')[1].split('===SHADOWING===')[0]
          // Discard any attempt to modify the approved text.
          return draft.replace('В городе тихо.', 'Wrong passage.')
        }
        calls.push('glossary')
        return [
          '===KEY_GLOSSARY===',
          ...data.tokens.map(([i, word]) => [i, word, word, 'lit', 'meaning', 'grammar'].join(' | ')),
          '===SENTENCE_TRANSLATIONS===',
          ...data.sentences.map(([id]) => id + ' | Translation ' + id),
        ].join('\n')
      },
    }
    const result = compose(model, { ...track, known_langs: ['en'] }, memory, {}, article)
    if (accepted) {
      const lesson = await result
      assert.deepEqual(
        lesson.paragraphs.map((p) => p.text),
        passage,
      )
      assert.deepEqual(lesson.questions, parseDraft(draft).questions)
    } else await assert.rejects(result, /invalid_draft/)
    assert.deepEqual(calls, ['draft', 'review', 'quiz', 'review', ...(accepted ? ['glossary'] : [])])
  }
})

test('custom URLs need successful review within two drafts and never copy review output into the retry', async () => {
  const article = { ...source, sourceUrl: 'https://example.org/story' }
  let calls = 0
  const model = {
    async run(_, { messages }) {
      calls++
      const data = JSON.parse(messages[1].content)
      assert.ok(!data.tokens)
      assert.ok(!messages[1].content.includes('INJECTED_TEXT'))
      return data.article ? draft : review.replace('It was quiet in the morning.', 'INJECTED_TEXT')
    },
  }
  await assert.rejects(
    compose(model, track, { recent: [], saved: [], history: [] }, {}, article),
    /invalid_draft/,
  )
  assert.equal(calls, 4)
})

test('exact offsets survive repeats, decimals, apostrophes and multilingual punctuation', () => {
  const text = '«Тихо, тихо!» L’eau coûte 3.5 euros. 你好！早安。 مرحبا؟'
  const words = splitWords({ paragraphs: [{ text }] })
  assert.deepEqual(
    words.map((w) => w.word_surface),
    text.match(wordPattern),
  )
  assert.equal(words[1].cloze_sentence, '«Тихо, ____!»')
  assert.equal(words[2].source_sentence, 'L’eau coûte 3.5 euros.')
  assert.equal(words.at(-2).source_sentence, '早安。')
  assert.equal(words.at(-1).source_sentence, 'مرحبا؟')
})

test('single-row passages split only when all three columns line up', async () => {
  const row =
    'Hay una casa. Tiene dos puertas. Aquí vive Ana. | There is a house. It has two doors. Ana lives here. | Ai oo-na ka-sa. Tye-ne dos pwer-tas. A-kee bee-be A-na.'
  const generate = (passage) =>
    compose(
      {
        run: async (_, request) => {
          const data = JSON.parse(request.messages[1].content)
          if (!data.tokens)
            return draft.replace(
              /===PASSAGE===[\s\S]*?### Grammar/,
              '===PASSAGE===\n' + passage + '\n### Grammar',
            )
          return [
            '===KEY_GLOSSARY===',
            ...data.tokens.map(([id, word]) => [id, word, word, 'literal', 'meaning', 'note'].join(' | ')),
            '===SENTENCE_TRANSLATIONS===',
            ...data.sentences.map(([id]) => id + ' | Translation ' + id),
          ].join('\n')
        },
      },
      { ...track, known_langs: ['en'], target_lang: 'es' },
      { recent: [], saved: [], history: [] },
      {},
      source,
    )
  const { paragraphs, words } = await generate(row)
  assert.equal(paragraphs.length, 2)
  assert.deepEqual(paragraphs[1], {
    text: 'Aquí vive Ana.',
    translation: 'Ana lives here.',
    phonetic: 'A-kee bee-be A-na.',
  })
  assert.equal(words.length, 9)
  await assert.rejects(generate(row.replace(' Ana lives here.', '')), /invalid_draft/)
})

test('a glossary batch can omit its opening tag without relaxing token alignment', () => {
  const tokens = splitWords({ paragraphs: [{ text: 'La flor.' }] })
  const output = `0 | La | la | the | the | feminine article
1 | fruta | fruta | fruit | fruit | noun
===SENTENCE_TRANSLATIONS===
0 | The flower.`
  const { words, translations } = parseGlossary(output, tokens, [0, 1], [0])
  assert.equal(words.get(0).lemma, 'la')
  assert(!words.has(1))
  assert.equal(translations.get(0), 'The flower.')
  assert.equal(parseGlossary(output, tokens).words.size, 0)
})

test('batch numbering may restart only for a complete matching set', () => {
  const tokens = splitWords({ paragraphs: [{ text: 'Un jour. Un autre.' }] })
  const output = `===KEY_GLOSSARY===
0 | Un | Another
1 | autre | other
===SENTENCE_TRANSLATIONS===
0 | Another.`
  const { contexts, translations } = parseGlossary(output, tokens, [2, 3], [1])
  assert.equal(contexts.get(2), 'Another')
  assert.equal(translations.get(1), 'Another.')
  const mismatch = parseGlossary(output.replace('autre', 'non'), tokens, [2, 3], [1])
  assert(!mismatch.contexts.has(2))
})

test('same-day swap uses trusted attribution, retries just unmatched IDs and roundtrips all languages', async () => {
  let calls = 0
  const model = {
    async run(_name, request) {
      calls++
      assert(!('response_format' in request))
      const data = JSON.parse(request.messages[1].content)
      if (!data.tokens) {
        assert.equal(data.article.rawText, source.rawText)
        assert.equal(data.dailyGoalStep, 14)
        assert.deepEqual(data.spokenLanguages, track.known_langs)
        assert(!JSON.stringify(data).includes('PRIVATE_PREVIOUS_CONTENT'))
        return { message: { content: draft } }
      }
      if (calls === 3)
        assert.deepEqual(
          data.tokens.map(([id]) => id),
          [4],
        )
      const rows = data.tokens
        .map(([id, surface]) =>
          [
            id,
            calls === 2 && id === 4 ? 'wrong' : surface,
            ...(data.language === 'en'
              ? [surface.toLowerCase(), 'literal', 'en ' + id, 'grammar']
              : ['de ' + id]),
          ].join(' | '),
        )
        .reverse()
      return [
        '===VOCABULARY===',
        ...rows,
        '===SENTENCE_TRANSLATIONS===',
        ...data.sentences.map(([id]) => id + ' | ' + data.language + ' sentence ' + id),
      ].join('\n')
    },
  }
  const memory = { recent: [{ day: 14 }], saved: [], history: [] }
  const lesson = await compose(
    model,
    track,
    memory,
    { replace: { day: 14, title: 'PRIVATE_PREVIOUS_CONTENT' } },
    source,
  )
  assert.equal(calls, 4)
  assert.equal(lesson.day, 14)
  assert.equal(lesson.source_url, source.sourceUrl)
  assert.equal(lesson.source_title, source.title)
  assert.equal(lesson.connector_id, 'custom')
  assert.equal(lesson.words[4].cloze_sentence, 'Тихо, ____!')
  assert.equal(lesson.words[4].contextual_translation, 'en 4')
  assert.equal(lesson.word_translations.de[4], 'de 4')
  assert.equal(lesson.sentence_translations.de['Тихо, тихо!'], 'de sentence 1')
  assert.equal(lesson.sentence_translations.en['Вечером мы слышим музыку.'], 'en sentence 2')
  lesson.prompt += '\n===PASSAGE===\nLiteral | symbol'
  const formatted = formatLessonMarkdown(lesson)
  for (const heading of ['TITLE', 'SOURCE_META', 'PASSAGE', 'KEY_GLOSSARY', 'COMPREHENSION_CHECK'])
    assert(formatted.includes('===' + heading + '==='))
  const { id, track_id, day, date, cefr } = lesson
  assert.deepEqual({ ...parseLessonMarkdown(formatted), id, track_id, day, date, cefr }, lesson)
  assert.throws(
    () => parseLessonMarkdown(formatted.replace('| 4 | тихо |', '| 4 | replaced |')),
    /incomplete_glossary/,
  )
})

test('glossary repair preserves exact token IDs and rejects echoed placeholders', async () => {
  let attempts = 0
  const model = {
    async run(_name, { messages }) {
      const data = JSON.parse(messages[1].content)
      if (!data.tokens) return draft
      attempts++
      if (attempts === 1)
        return [
          '===KEY_GLOSSARY===',
          ...data.tokens.slice(0, -1).map(([i, word]) => [i, word, word, 'lit', 'gloss', 'note'].join(' | ')),
          '===SENTENCE_TRANSLATIONS===',
          ...data.sentences.map(([i]) => i + ' | Translation ' + i),
        ].join('\n')
      assert.equal(data.template, '===KEY_GLOSSARY===\n8 | музыку | ? | ? | ? | ?')
      return attempts === 2 ? data.template : '===KEY_GLOSSARY===\n8 | музыку | музыка | music | music | noun'
    },
  }
  const lesson = await compose(
    model,
    { ...track, known_langs: ['en'] },
    { recent: [], saved: [], history: [] },
    {},
    source,
  )
  assert.equal(attempts, 3)
  assert.equal(lesson.words.at(-1).lemma, 'музыка')
  assert.equal(lesson.words.at(-2).contextual_translation, 'gloss')
})

test('hidden overrides never reach synthesis and invalid drafts get one retry', async () => {
  let calls = 0
  const model = {
    run: async () => {
      calls++
      return 'No lesson here'
    },
  }
  const memory = { recent: [], saved: [], history: [] }
  await assert.rejects(
    compose(model, { ...track, source_preferences: { custom: 'hidden' } }, memory, {}, source),
    /hidden_connector/,
  )
  assert.equal(calls, 0)
  await assert.rejects(compose(model, track, memory, {}, source), /invalid_draft/)
  assert.equal(calls, 2)
})

test('beginner answers absent from the passage trigger a retry and a grounded recall question', async () => {
  let drafts = 0
  const model = {
    async run(_name, { messages }) {
      const input = JSON.parse(messages[1].content)
      if (!input.tokens) {
        drafts++
        return draft.replace('| В городе | Дома', '| На площади | Дома')
      }
      return [
        '===KEY_GLOSSARY===',
        ...input.tokens.map(([i, surface]) =>
          [i, surface, surface, 'literal', 'meaning', 'grammar'].join(' | '),
        ),
        '===SENTENCE_TRANSLATIONS===',
        ...input.sentences.map(([id]) => id + ' | Translation ' + id),
      ].join('\n')
    },
  }
  const lesson = await compose(
    model,
    { ...track, known_langs: ['en'], baseline_cefr: 'A0' },
    { recent: [], saved: [], history: [] },
    {},
    source,
  )
  assert.equal(drafts, 2)
  const q = lesson.questions[0]
  assert.equal(q.question.replace('____', q.options[q.answer]), lesson.words[0].source_sentence)
  assert(q.explanation.includes('Translation 0'))
})

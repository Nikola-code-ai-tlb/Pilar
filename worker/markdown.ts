import { connectors, topics, type Lesson, type Word, wordPattern } from '../src/model.ts'
import { profiles } from '../src/languages.ts'
import { stripMarks } from '../src/marks.ts'
import { sentences, wordMatches } from '../src/text.ts'

export type Draft = Pick<
  Lesson,
  'title' | 'translation' | 'paragraphs' | 'bridges' | 'questions' | 'shadow' | 'prompt'
>
type Content = Omit<Lesson, 'id' | 'track_id' | 'day' | 'date' | 'cefr' | 'audio' | 'superseded'>
type Row = string[]

// The only tokenization used for glosses, cloze answers and alignment is the reader's.
// Recover sentence boundaries locally, including quotes after punctuation and decimal numbers.
export { sentences } from '../src/text.ts'

type Passage = { paragraphs: { text: string }[] }

export function splitWords(draft: Passage, language?: string) {
  return tokensFor(draft, (text) => wordMatches(text, language))
}

// Use the same whole-paragraph word boundaries as the reader, even when two
// sentences touch or the same sentence appears twice.
function tokensFor({ paragraphs }: Passage, matches: (text: string) => { text: string; index: number }[]) {
  return paragraphs.flatMap(({ text }) => {
    const spans = matches(text)
    let cursor = 0
    let i = 0
    return sentences(text).flatMap((sentence) => {
      const start = text.indexOf(sentence, cursor)
      cursor = start + sentence.length
      const first = i
      while (i < spans.length && spans[i].index < cursor) i++
      return spans.slice(first, i).map(({ text: surface, index }) => {
        const offset = index - start
        return {
          word_surface: surface,
          source_sentence: sentence,
          cloze_sentence: sentence.slice(0, offset) + '____' + sentence.slice(offset + surface.length),
        }
      })
    })
  })
}

const aliases: Record<string, string> = {
  SOURCE: 'SOURCE_META',
  VOCABULARY: 'KEY_GLOSSARY',
  GLOSSARY: 'KEY_GLOSSARY',
  QUESTIONS: 'COMPREHENSION_CHECK',
  EXERCISES: 'COMPREHENSION_CHECK',
  SHADOWING: 'SHADOW',
  WRITING: 'PROMPT',
  TRANSLATIONS: 'SENTENCE_TRANSLATIONS',
  KEYSTONE_NOTES: 'BRIDGES',
  GRAMMAR_BRIDGES: 'BRIDGES',
}

function formatRow(...values: (string | number | undefined | null)[]) {
  const escaped = values.map((v) =>
    String(v ?? '').replace(/[\\|\n]/g, (c) => (c === '\n' ? '\\n' : '\\' + c)),
  )
  return '| ' + escaped.join(' | ') + ' |'
}

function parseRow(line: string): Row {
  const cells = ['']
  line = line.replace(/^\|\s*|\s*(?<!\\)\|$/g, '')
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '|' || line[i] === '\t') cells.push('')
    else if (line[i] === '\\' && ['|', '\\', 'n'].includes(line[i + 1])) {
      const next = line[++i]
      cells[cells.length - 1] += next === 'n' ? '\n' : next
    } else cells[cells.length - 1] += line[i]
  }
  return cells.map((s) => s.trim().replace(/^(?:\*\*|`)(.+?)(?:\*\*|`)$/u, '$1'))
}

// Accept fenced Markdown, headings, list markers, and tables with optional header rows.
// Heading recognition is anchored to a complete line to keep delimiters inside data inert.
function readSections(markdown: string) {
  const sections = new Map<string, Row[]>()
  let current: Row[] | undefined
  for (let line of markdown.split(/\r?\n/u)) {
    line = line.trim()
    if (!line || /^```/.test(line)) continue
    const heading = line
      .replace(/\*\*/g, '')
      .match(/^(?:#{1,6}\s*(?:={2,})?|={2,})\s*([a-z][a-z _-]*?)\s*:?(?:={2,})?\s*$/i)
    if (heading) {
      const key = heading[1].toUpperCase().replace(/[ -]+/g, '_')
      const name = aliases[key] ?? key
      current = sections.get(name) ?? []
      sections.set(name, current)
      continue
    }
    if (!current || /^[| :-]+$/.test(line)) continue
    const row = parseRow(line.replace(/^(?:[-*+] |\d+[.)] )\s*/, ''))
    if (
      row.length > 1 &&
      /^(?:id|index|word id|sentence id|question|target(?: text)?|text|source name|grammar point|paragraph|concept|language)$/i.test(
        row[0],
      )
    )
      continue
    current.push(row)
  }
  return (name: string) => sections.get(name) ?? []
}

function answerIndex(value: string, options: string[]) {
  const normalize = (s: string) => s.normalize('NFKC').trim().toLowerCase()
  const key = normalize(value).replace(/^answer(?:\s*:\s*|\s+)/, '')
  const label = key.match(/^([abc123])(?:[.):]\s*|\s+|$)(.*)$/u)
  const index = label ? 'abc123'.indexOf(label[1]) % 3 : -1
  if (label && !label[2]) return index
  // An answer written out as "A dog" may be option B. Never guess from its
  // first character or silently accept a label contradicting the option text.
  const texts = options.map(normalize)
  if (texts.includes(key)) return texts.indexOf(key)
  return label && label[2] === texts[index] ? index : -1
}

export function parseDraft(markdown: string): Draft {
  const section = readSections(markdown)
  // Some models put the target title inside the first delimiter and its
  // translation immediately below. Recover only this complete two-line pair.
  const titles = section('TITLE').flat()
  if (!titles.length) {
    const pair = markdown
      .trimStart()
      .match(/^===([^=|\r\n]+)===\r?\n([^=|\r\n]+)\|?\r?\n===(?:SOURCE_META|PASSAGE)===/u)
    if (pair && !/^[A-Z_ ]+$/u.test(pair[1])) titles.push(pair[1].trim(), pair[2].trim())
  }
  const [title = '', translation = ''] = titles
  const paragraphs = section('PASSAGE')
    .filter((r) => r.length >= 2)
    .slice(0, 5)
    .map(([text, translated = '', phonetic]) => ({
      text,
      translation: translated,
      ...(phonetic ? { phonetic } : {}),
    }))
  const bridges = section('BRIDGES')
    .flatMap((row) => (row.length === 4 ? [row.slice(0, 2), row.slice(2)] : [row]))
    .filter((r) => r.length >= 2)
    .slice(0, 2)
    .map(([title, body]) => ({ title, body }))
  const questions = section('COMPREHENSION_CHECK')
    .filter((r) => r.length === 7)
    .slice(0, 4)
    .map(([question, a, b, c, correct, explanation, concept]) => {
      const options = [a, b, c]
      // A localized answer label is unambiguous only with all three matching,
      // ordered choice prefixes. Never guess from a single Cyrillic letter.
      const labels = 'АБВ'
      if (
        /^[АБВ]$/u.test(correct) &&
        options.every((text, index) => text[0] === labels[index] && /^[АБВ][.)]\s+\S/u.test(text))
      ) {
        return {
          question,
          options: options.map((text) => text.slice(2).trim()),
          answer: labels.indexOf(correct),
          explanation,
          concept,
        }
      }
      return { question, options, answer: answerIndex(correct, options), explanation, concept }
    })
  const lines = paragraphs.flatMap((p) => sentences(p.text))
  const shadow = section('SHADOW')[0]?.[0]
  return {
    title,
    translation,
    paragraphs,
    bridges,
    questions,
    shadow: lines.includes(shadow) ? shadow : (lines[0] ?? ''),
    prompt: section('PROMPT')[0]?.[0] ?? '',
  }
}

type Gloss = Pick<
  Word,
  'lemma' | 'literal_translation' | 'contextual_translation' | 'morphology_note' | 'reading'
>
type Token = { word_surface: string }

// Imported Markdown has no target language field. Infer a reading type only for
// these older rows. Connected/local generation always uses the target profile.
function importedReadingType(surface: string, value: string) {
  if (/\p{Script=Cyrillic}/u.test(surface)) return 'stress'
  if (/\p{Script=Arabic}/u.test(surface)) return 'vowels'
  if (/\p{Script=Han}/u.test(surface)) return /\p{Script=Hiragana}/u.test(value) ? 'furigana' : 'pinyin'
}

// A pronunciation hint must never change the spelling, token boundaries or
// glossary alignment. Old six-column glossaries simply have no hint.
export function wordReading(surface: string, candidate?: string, language?: string) {
  if (!candidate || candidate.length > 120) return
  const value = candidate.normalize('NFC')
  if (value === surface) return
  const kind = language ? profiles[language]?.reading : importedReadingType(surface, value)
  if (kind === 'stress') {
    if (stripMarks(value, language ?? 'ru') !== surface || /(?<![аеёєиіїоуыэюя])\u0301/iu.test(value)) return
    if (value.split('-').some((part) => part.split('\u0301').length > 2)) return
    return value
  }
  if (kind === 'vowels' && /^\p{Script=Arabic}/u.test(value) && stripMarks(value, 'ar') === surface)
    return value
  if (!/\p{Script=Han}/u.test(surface)) return
  if (kind === 'furigana' && /^\p{Script=Hiragana}[\p{Script=Hiragana}ー]*$/u.test(value)) return value
  if (kind === 'pinyin' && /^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿê'’ -]+$/iu.test(value)) {
    // Neutral-tone particles can be unmarked. Do not accept plain glosses.
    if (
      /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]/iu.test(value) ||
      /^(de|le|ma|ba|ne|men|zi|ge|zhe|guo|a|o|ya)$/iu.test(value)
    )
      return value
  }
}

// Small models sometimes restart numbering at zero for each chunk. Only remap
// if every row is present, consecutively numbered, and matches the input order.
function absoluteRows(rows: Row[], requested: number[], tokens?: Token[]) {
  if (rows.every(([id]) => requested.includes(Number(id)))) return rows
  const base = Number(rows[0]?.[0])
  if (
    rows.length === requested.length &&
    (base === 0 || base === 1) &&
    rows.every(
      ([id, surface], i) =>
        Number(id) === i + base && (!tokens || tokens[requested[i]]?.word_surface === surface),
    )
  ) {
    return rows.map((row, i) => [String(requested[i]), ...row.slice(1)])
  }
  return rows
}

// An omitted row must never move an adjacent translation onto a different occurrence.
export function parseGlossary(
  markdown: string,
  tokens: Token[],
  pending: number[] = [],
  contextIds: number[] = [],
  language?: string,
) {
  const section = readSections(markdown)
  const words = new Map<number, Gloss>()
  const contexts = new Map<number, string>()
  const translations = new Map<number, string>()
  // Responses to a batch can start at the first numbered row. Keep the
  // surface and ID checks below, and prefer any explicitly labeled glossary.
  let rows = section('KEY_GLOSSARY')
  if (pending.length && !rows.length && /^\s*\|?\s*\d+\s*\|/u.test(markdown))
    rows = readSections('===KEY_GLOSSARY===\n' + markdown)('KEY_GLOSSARY')
  for (const [id, surface, lemma, literal, context, morphology, sound] of absoluteRows(
    rows,
    pending,
    tokens,
  )) {
    const index = Number(id)
    if (!/^\d+$/.test(id) || tokens[index]?.word_surface !== surface) continue
    if (lemma && literal && context && morphology) {
      const reading = wordReading(surface, sound, language)
      words.set(index, {
        lemma: /^[-–—]+$/.test(lemma) ? surface.toLocaleLowerCase(language) : lemma,
        literal_translation: literal,
        contextual_translation: context,
        morphology_note: morphology,
        ...(reading ? { reading } : {}),
      })
      contexts.set(index, context)
    } else if (lemma && !literal) contexts.set(index, lemma)
  }
  for (const [id, text] of absoluteRows(section('SENTENCE_TRANSLATIONS'), contextIds)) {
    if (/^\d+$/.test(id) && text) translations.set(Number(id), text)
  }
  return { words, contexts, translations }
}

export function formatLessonMarkdown(lesson: Draft & Partial<Content>): string {
  const words = lesson.words ?? []
  const lines = [...new Set(words.map((w) => w.source_sentence))]
  return [
    '===TITLE===',
    formatRow(lesson.title, lesson.translation),
    ...(lesson.title_translations
      ? [
          '===TITLE_TRANSLATIONS===',
          ...Object.entries(lesson.title_translations).map(([language, title]) => formatRow(language, title)),
        ]
      : []),
    '===SOURCE_META===',
    formatRow(
      lesson.connector_id,
      lesson.connector_source,
      lesson.source_title,
      lesson.source_url,
      lesson.published_at,
      lesson.source_topic,
    ),
    '===PASSAGE===',
    ...lesson.paragraphs.map((p) => formatRow(p.text, p.translation, p.phonetic)),
    '===KEY_GLOSSARY===',
    ...words.map((w, id) =>
      formatRow(
        id,
        w.word_surface,
        w.lemma,
        w.literal_translation,
        w.contextual_translation,
        w.morphology_note,
        ...(w.reading ? [w.reading] : []),
      ),
    ),
    '===SENTENCE_TRANSLATIONS===',
    ...Object.entries(lesson.sentence_translations ?? {}).flatMap(([language, lookup]) =>
      lines.map((s, i) => formatRow(language, i, lookup[s])),
    ),
    '===WORD_TRANSLATIONS===',
    ...Object.entries(lesson.word_translations ?? {}).flatMap(([language, values]) =>
      values.map((value, i) => formatRow(language, i, value)),
    ),
    '===BRIDGES===',
    ...lesson.bridges.map((b) => formatRow(b.title, b.body)),
    '===COMPREHENSION_CHECK===',
    ...lesson.questions.map((q) =>
      formatRow(q.question, ...q.options, 'ABC'[q.answer], q.explanation, q.concept),
    ),
    '===SHADOW===',
    formatRow(lesson.shadow),
    '===PROMPT===',
    formatRow(lesson.prompt),
  ].join('\n')
}

function languageRows(rows: Row[], length: number) {
  const languages = new Map<string, string[]>()
  for (const [lang, id, text] of rows) {
    if (!/^[a-z]{2,3}$/i.test(lang) || !/^\d+$/.test(id) || Number(id) >= length || !text) continue
    const values = languages.get(lang) ?? Array<string>(length).fill('')
    values[Number(id)] = text
    languages.set(lang, values)
  }
  return [...languages.entries()].filter(([, values]) => values.every(Boolean))
}

export function parseLessonMarkdown(markdown: string): Content {
  const draft = parseDraft(markdown)
  const section = readSections(markdown)
  const [id, connector_source, source_title, source_url, published_at, topic] =
    section('SOURCE_META')[0] ?? []
  const source_topic = topics.find((t) => t === topic)
  const connector_id = connectors.find((c) => c.id === id)?.id
  let tokens = splitWords(draft)
  let { words } = parseGlossary(markdown, tokens)
  if (
    words.size !== tokens.length &&
    draft.paragraphs.some((p) => /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(p.text))
  ) {
    // Legacy exports may use an entire unspaced phrase as a single word.
    // Accept that representation only if every indexed surface still matches.
    tokens = tokensFor(draft, (text) =>
      Array.from(text.matchAll(wordPattern), (m) => ({ index: m.index, text: m[0] })),
    )
    if (section('KEY_GLOSSARY').length !== tokens.length) throw new Error('incomplete_glossary')
    words = parseGlossary(markdown, tokens).words
  }
  if (!tokens.length || words.size !== tokens.length) throw new Error('incomplete_glossary')
  const lines = [...new Set(tokens.map((t) => t.source_sentence))]
  const translated = languageRows(section('SENTENCE_TRANSLATIONS'), lines.length)
  const terms = languageRows(section('WORD_TRANSLATIONS'), tokens.length)
  const titles = section('TITLE_TRANSLATIONS').filter(([code, title]) => /^[a-z]{2,3}$/.test(code) && title)
  return {
    ...draft,
    ...(titles.length ? { title_translations: Object.fromEntries(titles) } : {}),
    connector_source,
    source_title,
    source_url,
    connector_id,
    published_at: published_at || null,
    ...(source_topic ? { source_topic } : {}),
    words: tokens.map((token, i) => ({ ...token, ...words.get(i)! })),
    ...(translated.length
      ? {
          sentence_translations: Object.fromEntries(
            translated.map(([lang, values]) => [
              lang,
              Object.fromEntries(lines.map((line, i) => [line, values[i]])),
            ]),
          ),
        }
      : {}),
    ...(terms.length ? { word_translations: Object.fromEntries(terms) } : {}),
  }
}

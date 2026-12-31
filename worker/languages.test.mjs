import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  profiles,
  languages,
  sampleLanguages,
  variantFor,
  isAvailable,
  matchesScript,
  speechVoices,
} from '../src/languages.ts'
import { wordMatches, passageParts } from '../src/text.ts'
import { displayText, loadTraditional } from '../src/reading.ts'
import { startsFor } from './speech.ts'
import { speakLocal } from '../local/server.mjs'
import { elevenVoice } from './elevenlabs.ts'
import { speak } from '../speech/engine.mjs'
import { annotate } from '../src/content/lexicon.ts'
import { readings } from '../src/content/readings.ts'
import { sourceSamples } from '../src/content/sourceSamples.ts'
import { stripMarks } from '../src/marks.ts'
import * as textTools from '../src/text.ts'

test('browser speech keeps CJK punctuation, word offsets and mid-sentence starts', () => {
  const words = ['私', 'は', '本', 'を', '読み', 'ます'].map((word_surface) => ({
    word_surface,
    source_sentence: '私は本を読みます。',
  }))
  assert.deepEqual(textTools.spokenChunk(words, 0, 2, 5), { text: '本を読みます。', offsets: [0, 1, 2, 4] })
})

test('bundled Russian readings offer stress without changing saved surfaces or timing', () => {
  const words = [
    ...readings.flatMap((r) => r.paragraphs.flatMap((p) => annotate(p.text))),
    ...sourceSamples.flatMap((l) => l.words),
  ]
  const long = words.filter(
    (w) => (w.word_surface.match(/[аеёиоуыэюя]/giu)?.length ?? 0) > 1 && !/ё/iu.test(w.word_surface),
  )
  const missing = long.filter((w) => !w.reading?.includes('\u0301'))
  assert.deepEqual([...new Set(missing.map((w) => w.word_surface.toLowerCase()))], [])
  for (const word of long) assert.equal(stripMarks(word.reading, 'ru'), word.word_surface)
  assert.equal(words.find((w) => w.word_surface === 'Акрополь').reading, 'Акро́поль')
})

test('regional narration is selected from the same registry and rejects unrelated voices', async () => {
  const env = { ELEVENLABS_LANGUAGES: 'es', ELEVENLABS_API_KEY: 'example' }
  const mexican = variantFor('es', 'es-MX')
  assert.ok(mexican.elevenlabs)
  assert.equal(elevenVoice(env, 'es', 'es-MX').id, mexican.elevenlabs.id)
  assert.notEqual(elevenVoice(env, 'es', 'es-MX').id, elevenVoice(env, 'es').id)
  assert.equal(elevenVoice(env, 'es', 'pt-BR'), undefined)
  assert.equal(speechVoices.es.variants['es-MX'], 'es-419')
  await assert.rejects(speak('es', 'Buenos días.', false, 'pt-BR'), /Unsupported voice/)
})

test('one registry controls availability, sample selection, teaching, variants and voices', () => {
  assert.equal(Object.keys(profiles).length, 18)
  assert.deepEqual(sampleLanguages.slice().sort(), ['de', 'es', 'fr', 'it', 'ru'])
  for (const [code, profile] of Object.entries(profiles)) {
    assert.ok(isAvailable(code))
    assert.equal(languages[code], profile.name)
    assert.ok(
      profile.nativeName && profile.grammar && profile.focus && profile.pronunciation && profile.script,
    )
    assert.ok(matchesScript(profile.example?.form ?? '', code), code)
    assert.ok(profile.example.explanation.length > 15)
    assert.equal(speechVoices[code].voice, variantFor(code)?.espeak ?? profile.espeak)
    assert.match(profile.elevenlabs.id, /^[\da-zA-Z]{20}$/)
    assert.equal(variantFor(code), profile.variants?.[0])
    assert.equal(variantFor(code, 'fake'), undefined)
    for (const v of profile.variants ?? []) assert.equal(variantFor(code, v.id), v)
  }
  for (const key of ['constructor', '__proto__', null, 'es-MX', 42, '']) assert.equal(isAvailable(key), false)
  assert.equal(variantFor('es', 'es-MX').id, 'es-MX')
  assert.equal(variantFor('ar', 'es-MX'), undefined)
  assert.equal(matchesScript('Српски', 'sr'), true)
  assert.equal(matchesScript('French', 'sr'), false)
  assert.equal(matchesScript('ことば', 'ja'), true)
})

test('regional defaults are usable in the browser and in local narration', async () => {
  assert.equal(speechVoices.pt.voice, 'pt-br')
  for (const p of Object.values(profiles)) {
    for (const variant of p.variants ?? []) assert.doesNotThrow(() => new Intl.Locale(variant.id))
  }
  for (const [language, variant] of [
    ['es', 'pt-BR'],
    ['xx', undefined],
  ]) {
    await assert.rejects(speakLocal({ language, variant, text: 'Hola' }), { status: 400 })
  }
})

test('reader respects stored token boundaries and punctuation, including older unsegmented lessons', () => {
  const words = ['前', '我', '爱', '北京', '我', '爱', '北京'].map((word_surface) => ({ word_surface }))
  const parts = passageParts('我爱北京，我爱北京！', words, 1)
  assert.equal(parts.map((p) => p.text).join(''), '我爱北京，我爱北京！')
  assert.deepEqual(
    parts.filter((p) => p.index !== undefined).map((p) => p.index),
    [1, 2, 3, 4, 5, 6],
  )
  assert.deepEqual(passageParts('你好世界。', [{ word_surface: '你好世界' }], 0), [
    { text: '你好世界', index: 0 },
    { text: '。' },
  ])
})

test('unspaced words have distinct speech timestamps in Unicode and real local narration', async () => {
  const text = '📖我爱北京。'
  assert.deepEqual(
    startsFor(
      text,
      [
        [1, 0],
        [2, 320],
        [3, 580],
      ],
      1.2,
      'zh',
    ),
    [0, 0.32, 0.58],
  )
  assert.deepEqual(
    wordMatches('L’eau, повтор! Что-то…', 'fr').map((w) => w.text),
    ['L’eau', 'повтор', 'Что-то'],
  )
  for (const [language, text] of [
    ['zh', '我爱北京。学生在学校学习。'],
    ['ja', '私は本を読みます。東京に行きます。'],
  ]) {
    const expected = wordMatches(text, language)
    assert.ok(expected.length >= 6)
    assert.ok(expected.every((m) => text.slice(m.index, m.index + m.text.length) === m.text))
    const { starts, duration } = await speakLocal({ language, text, speed: 'native' })
    assert.equal(starts.length, expected.length)
    assert.ok(starts.every((s, i) => s >= 0 && s < duration && (!i || s > starts[i - 1])))
  }
})

test('optional reading layers preserve canonical text and script casing', async () => {
  assert.equal(
    displayText('Љиљана воли Његоша. ЏЕМ. Ђак.', 'sr', 'latin'),
    'Ljiljana voli Njegoša. DŽEM. Đak.',
  )
  assert.equal(displayText('Љиљана', 'sr', 'cyrillic'), 'Љиљана')
  assert.equal(displayText('сокро́вища', 'ru'), 'сокровища')
  assert.equal(displayText('سَلَامٌ', 'ar'), 'سلام')
  assert.equal(displayText('سَلَامٌ', 'ar', 'vowels'), 'سَلَامٌ')
  assert.equal(displayText('إلى', 'ar'), 'إلى')
  assert.equal(displayText('Украї́на', 'uk'), 'Україна')
  assert.equal(displayText('Украї́на', 'uk', 'stress'), 'Украї́на')
  assert.equal(displayText('γράφω', 'el'), 'γράφω')
  await loadTraditional()
  assert.equal(displayText('图书馆和学校', 'zh', 'traditional'), '圖書館和學校')
  assert.equal(displayText('图书馆和学校', 'zh', 'simplified'), '图书馆和学校')
})

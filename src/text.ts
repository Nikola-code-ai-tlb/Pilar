import { wordPattern } from './model.ts'
import { profiles } from './languages.ts'
import type { Word } from './model.ts'

type SpokenWord = Pick<Word, 'word_surface' | 'source_sentence'>

function sentenceOffsets(words: SpokenWord[], first: number, last: number) {
  const sentence = words[first].source_sentence
  const offsets: number[] = []
  let cursor = 0
  for (let i = first; i <= last && words[i].source_sentence === sentence; i++) {
    const token = words[i].word_surface
    const start = sentence.indexOf(token, cursor)
    if (start < 0) break
    offsets.push(start)
    cursor = start + token.length
  }
  return offsets
}

// Equal sentence text can span several utterances. Fit the saved tokens into
// one copy at a time, without re-segmenting the lesson in the browser.
export function sentenceRange(words: SpokenWord[], index: number) {
  let first = index
  while (first > 0 && words[first - 1].source_sentence === words[index].source_sentence) first--
  for (;;) {
    const count = sentenceOffsets(words, first, words.length - 1).length || 1
    if (index < first + count) return { first, last: first + count - 1 }
    first += count
  }
}

// Browser speech reports UTF-16 offsets. Speak the actual sentence, including
// punctuation and natural spacing, even when playback resumes at a later token.
export function spokenChunk(words: SpokenWord[], first: number, index: number, last: number) {
  const sentence = words[first].source_sentence
  const offsets = sentenceOffsets(words, first, last).slice(index - first)
  const cut = index === first ? 0 : (offsets[0] ?? 0)
  return { text: sentence.slice(cut), offsets: offsets.map((n) => n - cut) }
}

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u
const segmenters = new Map<string, Intl.Segmenter>()

// Index into the original JS string. Keep decimal, apostrophe and hyphen rules
// for non-CJK words, even in multilingual paragraphs and imported lessons.
export function wordMatches(text: string, language?: string): { index: number; text: string }[] {
  const dictionary = !language || profiles[language]?.segmentation === 'dictionary'
  const result: { index: number; text: string }[] = []
  for (const match of text.matchAll(wordPattern)) {
    const value = match[0]
    if (!dictionary || !cjk.test(value)) {
      result.push({ index: match.index, text: value })
      continue
    }
    const locale = language || (kana.test(value) ? 'ja' : 'zh')
    let segmenter = segmenters.get(locale)
    if (!segmenter) {
      segmenter = new Intl.Segmenter(locale, { granularity: 'word' })
      segmenters.set(locale, segmenter)
    }
    for (const part of segmenter.segment(value)) {
      if (part.isWordLike) result.push({ index: match.index + part.index, text: part.segment })
    }
  }
  return result
}

// Display the exact boundaries the lesson was annotated and recorded with.
// Browser and server ICU versions may disagree, and older lessons can store a
// whole unspaced phrase as a single lookup. Never discard the intervening text.
export function passageParts(text: string, words: readonly { word_surface: string }[], offset: number) {
  const parts: { text: string; index?: number }[] = []
  let cursor = 0
  for (let i = offset; i < words.length && cursor < text.length; i++) {
    const surface = words[i].word_surface
    if (!surface) break
    const start = text.indexOf(surface, cursor)
    if (start < 0) break
    if (start > cursor) parts.push({ text: text.slice(cursor, start) })
    parts.push({ text: surface, index: i })
    cursor = start + surface.length
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return parts
}

export function sentences(text: string): string[] {
  return (text.match(/.+?(?:[!?…！？。؟।]+[»”’"')\]」』）]*|\.+[»”’"')\]」』）]*(?=\s|$)|$)/gsu) ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
}

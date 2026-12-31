import type { Lesson } from './model.ts'

// Compare sentences, never individual word glosses. Names, scores and short
// expressions can be identical in two languages. Require evidence of prose.
export function isCopiedTranslation(
  source: string,
  translated: string,
  sourceLanguage: string,
  translationLanguage: string,
) {
  if (sourceLanguage.split('-')[0] === translationLanguage.split('-')[0]) return false
  const normalize = (text: string) =>
    text
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\p{P}\s]+/gu, ' ')
      .trim()
  if (!translated || normalize(source) !== normalize(translated)) return false
  const words = source.match(/\p{L}[\p{L}\p{M}]*/gu) ?? []
  // Uncased scripts may have no spaces between words.
  if (!/[\p{Lu}\p{Ll}]/u.test(source)) return words.join('').length >= 10
  return words.length >= 3 && words.filter((word) => /^\p{Ll}/u.test(word)).length > words.length / 2
}

export function translatedText(source: string, value: string | undefined, target: string, code: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim() === '?') return
  if (!isCopiedTranslation(source, value, target, code)) return value
}

// Old editions can contain a complete word list but only partial sentences.
export function needsTranslation(lesson: Lesson, target: string, code: string) {
  const meanings = lesson.word_translations?.[code]
  const lines = lesson.sentence_translations?.[code]
  if (!lines || meanings?.length !== lesson.words.length) return true
  if (meanings.some((word) => typeof word !== 'string' || !word.trim() || word.trim() === '?')) return true
  const sources = new Set(lesson.words.map((word) => word.source_sentence))
  for (const source of sources) {
    if (!translatedText(source, lines[source], target, code)) return true
  }
  return false
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { illustratedGloss, nounPicture, nouns } from '../src/nouns.ts'

test('past sports lessons and saved vocabulary require a matching contextual meaning', () => {
  for (const [lemma, meaning, illustration, note] of [
    ['España', 'Spain', 'city', 'proper noun'],
    ['Cup', 'Cup', 'cup', 'proper noun'],
    ['red', 'net', 'racket', 'feminine singular noun'],
    ['delantero', 'forward', 'football', 'masculine singular noun'],
    ['delantero', 'football player', 'football', 'masculine singular noun'],
    ['дерево', 'wood', 'tree', 'noun · genitive'],
    ['она', 'the statue', 'statue', 'personal pronoun'],
    ['watch', 'watch', 'watch', 'verb'],
  ]) {
    const word = {
      lemma,
      literal_translation: illustration,
      contextual_translation: meaning,
      morphology_note: note,
    }
    assert.equal(nounPicture({ ...word, illustration }, 'es'), undefined, meaning)
    assert.equal(nounPicture({ ...word, lesson_id: 'past' }, 'es'), undefined, meaning)
    const fresh = illustratedGloss({ ...word, morphology_note: note + ' [art:' + illustration + ']' })
    assert.deepEqual(fresh, word)
  }
})

test('legacy noun matches retain articles and case-related prepositions, correcting stale tags', () => {
  const word = {
    lemma: 'колонна',
    morphology_note: 'Noun · plural',
    contextual_translation: 'between the columns',
    literal_translation: 'column',
  }
  assert.equal(nounPicture(word, 'ru'), 'column')
  assert.equal(nounPicture({ ...word, contextual_translation: 'of the columns' }, 'ru'), 'column')
  assert.equal(
    nounPicture({ ...word, contextual_translation: 'the pillars', illustration: 'book' }, 'ru'),
    'column',
  )
  assert.equal(nounPicture({ ...word, contextual_translation: 'newspaper column' }, 'ru'), undefined)
  assert.equal(
    nounPicture({ ...word, contextual_translation: 'the rackets', illustration: 'racket' }, 'es'),
    'racket',
  )
})

test('localized illustrated glosses retain exact noun matches without accepting arbitrary tags', () => {
  for (const [translation, tag, note] of [
    ['el libro', 'book', 'sustantivo'],
    ['les raquettes', 'racket', 'nom féminin pluriel'],
    ['die Brücke', 'bridge', 'Substantiv'],
    ['књига', 'book', 'именица'],
    ['本', 'book', '名詞'],
    ['Água', 'water', 'substantivo'],
    ['الكتاب', 'book', 'اسم'],
  ]) {
    const gloss = { contextual_translation: translation, morphology_note: note + ' [art:' + tag + ']' }
    const result = illustratedGloss(gloss)
    assert.equal(result.illustration, tag)
    assert.equal(result.morphology_note, note)
    assert.equal(nounPicture(result, 'es'), tag)
    assert.equal(nounPicture({ ...result, illustration: 'lamp' }, 'es'), undefined)
  }
  for (const illustration of nouns) {
    assert.equal(
      nounPicture({ morphology_note: 'noun', contextual_translation: 'xyz', illustration }, 'fr'),
      undefined,
    )
  }
})

test('a matching localized sense takes precedence over an English homograph', () => {
  const gloss = illustratedGloss({
    contextual_translation: 'camera',
    morphology_note: 'feminine singular noun [art:room]',
    lemma: 'room',
  })
  assert.equal(nounPicture(gloss, 'en'), 'room')
})

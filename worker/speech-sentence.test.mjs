import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sentenceRange, spokenChunk } from '../src/text.ts'

test('playback and seeking separate identical sentences while keeping repeated words together', () => {
  const sentence = ['你好', '你好', '吗'].map((word_surface) => ({
    word_surface,
    source_sentence: '你好，你好吗？',
  }))
  const words = [
    { word_surface: '嗨', source_sentence: '嗨！' },
    ...sentence,
    ...sentence,
    { word_surface: '再见', source_sentence: '再见！' },
  ]
  const first = sentenceRange(words, 1)
  assert.deepEqual(first, { first: 1, last: 3 })
  assert.deepEqual(sentenceRange(words, first.last + 1), { first: 4, last: 6 })
  const second = sentenceRange(words, 5)
  assert.deepEqual(second, { first: 4, last: 6 })
  assert.deepEqual(spokenChunk(words, second.first, 5, second.last), { text: '你好吗？', offsets: [0, 2] })
  assert.deepEqual(sentenceRange(words, second.first - 1), first)
})

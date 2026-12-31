import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveArtwork, publisherImage, artworkKey } from './artwork.ts'
import { extractArticle, feedEntries } from './connectors/extract.ts'
import { selectArticle } from './sources.ts'
import { illustratedGloss, nounPicture, nouns } from '../src/nouns.ts'

const image = await readFile('public/heroes/crystals.webp')
const lesson = {
  id: crypto.randomUUID(),
  connector_id: 'bbc',
  source_url: 'https://www.bbc.com/news/report',
  title: 'Тайна кристаллов',
  translation: 'The Secret of the Crystals',
  source_title: 'A private input that is not part of the illustration brief',
}
const sample = 'Researchers are analysing the oldest crystals in Australia to understand their origin.'
const photo = () => new Response(image, { headers: { 'Content-Type': 'image/webp' } })

test('article and RSS images stay associated with the selected article and out of the prose', async () => {
  const article =
    '<article><aside><img src="/ad.jpg" /></aside>' +
    '<img src="/tracker.gif" width="1" height="1" />' +
    '<figure><img data-src="/lead.webp" alt="Crystal"><figcaption><p>Photo courtesy of the author.</p></figcaption></figure>' +
    '<p>' +
    sample +
    '</p></article>'
  const extracted = extractArticle(article)
  assert.equal(extracted.imageUrl, '/lead.webp')
  assert.equal(extracted.rawText, sample)
  const metadata = '<meta property="og:image" content="https://ichef.bbci.co.uk/images/crystal.webp">'
  const item =
    '<item><title>Crystals</title><link>' +
    lesson.source_url +
    '</link>' +
    '<media:thumbnail url="https://ichef.bbci.co.uk/thumb.webp"/><description>' +
    sample +
    '</description></item>'
  assert.equal(feedEntries(item)[0].imageUrl, 'https://ichef.bbci.co.uk/thumb.webp')
  const story = await selectArticle(
    { path_topic: 'World News' },
    [],
    50,
    { connector_id: 'bbc' },
    async (url) =>
      url.includes('/rss') ? new Response('<rss>' + item + '</rss>') : new Response(metadata + article),
  )
  assert.equal(story.imageUrl, 'https://ichef.bbci.co.uk/images/crystal.webp')
  assert.equal(story.rawText, sample)
  const pasted = await selectArticle({}, [], 50, { custom: { text: metadata + article } })
  assert.equal(pasted.imageUrl, undefined)
})

test('bounded credential-free image download checks publisher, redirects, MIME, size and raster signatures', async () => {
  let count = 0
  const cover = await publisherImage(lesson, 'crystal.webp', async (url, init) => {
    assert.equal(init.redirect, 'manual')
    assert.equal(init.headers.Authorization, undefined)
    assert.equal(init.headers.Cookie, undefined)
    if (++count === 1) {
      assert.equal(url, 'https://www.bbc.com/news/crystal.webp')
      return new Response(null, { status: 302, headers: { Location: 'https://ichef.bbci.co.uk/1.webp' } })
    }
    assert.equal(url, 'https://ichef.bbci.co.uk/1.webp')
    return photo()
  })
  assert.equal(cover.mime, 'image/webp')
  assert.deepEqual(cover.bytes, image)
  for (const link of [
    'file:///etc/passwd',
    'https://localhost/x',
    'https://signed:secret@www.bbc.com/x',
    'https://stranger.example.org/a.jpg',
  ])
    await assert.rejects(publisherImage(lesson, link, photo))
  await assert.rejects(
    publisherImage(
      lesson,
      '/image',
      async () => new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/read' } }),
    ),
  )
  for (const link of ['http://www.bbc.com/logo.png', '/icons/default.jpg', '/logo.png'])
    assert.equal(await publisherImage(lesson, link, photo), undefined)
  for (const [body, type] of [
    ['<svg/>', 'image/svg+xml'],
    [image, 'image/jpeg'],
    ['<html>'.repeat(500), 'image/png'],
    [new Uint8Array(2 * 1024 * 1024 + 1), 'image/webp'],
  ])
    assert.equal(
      await publisherImage(
        lesson,
        '/asset',
        async () => new Response(body, { headers: { 'Content-Type': type } }),
      ),
      undefined,
    )
})

test('publisher image takes precedence and a failed image lookup generates a themed cover once', async (t) => {
  const user = crypto.randomUUID()
  const prompts = []
  const stored = []
  const env = {
    AI: {
      run: async (model, options) => {
        prompts.push({ model, ...options })
        return { image: image.toString('base64') }
      },
    },
    AUDIO: { put: async (id, data, options) => stored.push({ id, data, options }) },
  }
  // Emulate Workers' public-only fetch on this isolated Node test thread.
  globalThis.HTMLRewriter = class {}
  t.after(() => {
    delete globalThis.HTMLRewriter
  })
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('.webp') ? photo() : new Response('Missing', { status: 404 }),
  )
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'publisher')
  assert.equal(prompts.length, 0)
  assert.equal(stored[0].id, artworkKey(user, lesson.id))
  assert.equal(stored[0].options.httpMetadata.contentType, 'image/webp')
  assert.equal(await saveArtwork(env, user, lesson, '/missing.gif'), 'generated')
  assert.equal(prompts.length, 1)
  assert.match(prompts[0].prompt, /indigo/)
  assert.match(prompts[0].prompt, /Secret of the Crystals/)
  assert.ok(!prompts[0].prompt.includes(lesson.source_title))
  env.AI.run = async () => ({ image: 'invalid' })
  assert.equal(await saveArtwork(env, user, lesson), undefined)
  assert.equal(stored.length, 2)
})

test('noun art follows the concrete sense and ignores unrelated or unrecognized glossary tags', () => {
  assert.equal(new Set(nouns).size, 72)
  const word = {
    contextual_translation: 'the columns',
    literal_translation: 'column',
    morphology_note: 'Feminine noun · plural',
  }
  assert.equal(nounPicture(word, 'ru'), 'column')
  assert.equal(nounPicture({ ...word, morphology_note: 'Pronoun' }, 'ru'), undefined)
  assert.equal(
    nounPicture({ ...word, contextual_translation: 'wood', literal_translation: 'tree, wood' }, 'ru'),
    undefined,
  )
  assert.deepEqual(illustratedGloss({ morphology_note: 'nome [art:imaginary]' }), { morphology_note: 'nome' })
  const tagged = illustratedGloss({
    morphology_note: 'sustantivo [art:book]',
    contextual_translation: 'el libro',
    literal_translation: 'libro',
  })
  assert.equal(tagged.morphology_note, 'sustantivo')
  assert.equal(nounPicture(tagged, 'de'), 'book')
})

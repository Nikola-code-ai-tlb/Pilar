import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { saveArtwork, publisherImage, artworkKey, artworkResponse } from './artwork.ts'
import { extractArticle, feedEntries } from './connectors/extract.ts'
import { selectArticle } from './sources.ts'
import { illustratedGloss, nounPicture, nouns } from '../src/nouns.ts'

const image = await readFile('public/heroes/crystals.webp')
const lesson = {
  id: crypto.randomUUID(),
  connector_id: 'bbc',
  source_url: 'https://www.bbc.com/news/report',
  paragraphs: [{ text: 'A team in Australia studies ancient zircon.' }],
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

function studio(t) {
  const writes = [],
    requests = [],
    reviews = [],
    inspections = [],
    assets = [],
    transforms = []
  const style = Buffer.from('engraving')
  const user = crypto.randomUUID()
  const env = {
    ASSETS: {
      fetch: async (url) => {
        assets.push(url)
        return new Response(style, { headers: { 'Content-Type': 'image/webp' } })
      },
    },
    IMAGES: {
      info: async () => ({ format: 'image/webp', width: 1024, height: 448 }),
      input: (stream) => ({
        transform: (settings) => {
          transforms.push(settings)
          return {
            output: async () => {
              const bytes = Buffer.from(await new Response(stream).arrayBuffer())
              const jpeg = Buffer.concat([
                Buffer.from([255, 216, 255]),
                Buffer.alloc(550, bytes.equals(style) ? 19 : 81),
              ])
              return { response: () => new Response(jpeg) }
            },
          }
        },
      }),
    },
    AI: {
      run: async (model, options) => {
        if (options.messages) {
          if (options.messages[0].content.startsWith('Review the finished')) {
            inspections.push(options.messages[1].content)
            const verdict = env.verdicts.shift()
            if (verdict instanceof Error) throw verdict
            return { choices: [{ message: { content: verdict }, finish_reason: env.finish }] }
          }
          reviews.push(options.messages[1].content)
          const content = Array.isArray(env.brief) ? env.brief.shift() : env.brief
          return { choices: [{ message: { content } }] }
        }
        const form = await new Response(options.multipart.body, {
          headers: { 'Content-Type': options.multipart.contentType },
        }).formData()
        requests.push({ model, form })
        return { image: env.images.shift() }
      },
    },
    AUDIO: { put: async (key, data, options) => writes.push({ key, data, options }) },
    brief: 'MATCH | A geologist studying translucent zircon crystals',
    verdicts: Array(4).fill('PASS'),
    finish: 'stop',
    images: [image.toString('base64')],
  }
  globalThis.HTMLRewriter = class {}
  t.after(() => {
    delete globalThis.HTMLRewriter
  })
  const download = t.mock.method(globalThis, 'fetch', async (url) =>
    url.includes('crystal.webp') ? photo() : new Response('Missing', { status: 404 }),
  )
  return { env, user, writes, requests, reviews, inspections, assets, transforms, download }
}

test('a selected lead photo and Pilar engraving go to FLUX together, and only the render is saved', async (t) => {
  const { env, user, writes, requests, reviews, inspections, assets, transforms } = studio(t)
  const edition = {
    ...lesson,
    source_topic: 'Science & Nature',
    paragraphs: [{ text: 'An adapted detail of the research. https://example.com/a?private=1' }],
  }
  const key = artworkKey(user, lesson.id)
  const result = await saveArtwork(env, user, edition, '/crystal.webp?secret=private')
  assert.equal(result, 'reference')
  assert.equal(requests.length, 1)
  const { model, form } = requests[0]
  assert.equal(model, '@cf/black-forest-labs/flux-2-klein-4b')
  assert.equal(form.get('width'), '1024')
  assert.equal(form.get('height'), '448')
  assert.match(form.get('prompt'), /indigo/)
  assert.match(form.get('prompt'), /zircon crystals/)
  assert.match(form.get('prompt'), /image 1/)
  assert.deepEqual(transforms, Array(2).fill({ width: 480, height: 480, fit: 'scale-down' }))
  assert.equal(new URL(assets[0]).pathname, '/heroes/science.webp')
  assert.equal((await form.get('input_image_0').arrayBuffer()).byteLength, 553)
  assert.equal(new Uint8Array(await form.get('input_image_0').arrayBuffer())[5], 81)
  assert.equal(new Uint8Array(await form.get('input_image_1').arrayBuffer())[5], 19)
  assert.match(reviews[0][0].text, /adapted detail/)
  assert.match(reviews[0][1].image_url.url, /^data:image\/jpeg;base64,/)
  assert.ok(!JSON.stringify(reviews).includes('private'))
  assert.equal(inspections.length, 1)
  assert.match(inspections[0][0].text, /adapted detail/)
  assert.doesNotMatch(inspections[0][0].text, /secret|private|https/)
  assert.equal(inspections[0][1].image_url.url, 'data:image/webp;base64,' + image.toString('base64'))
  assert.equal(inspections[0][2].image_url.url, reviews[0][1].image_url.url)
  assert.doesNotMatch(form.get('prompt'), /private|https|adapted detail/)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].key, key)
  assert.deepEqual(writes[0].data, image)
  assert.equal(writes[0].options.httpMetadata.contentType, 'image/webp')
  assert.deepEqual(writes[0].options.customMetadata, {
    kind: 'reference',
    style: 'engraving',
    focus: 'passage',
    review: 'approved-v1',
    render: '1',
  })
})

test('an unrelated photo, a missing photo and an absent photo all illustrate the passage using the house style', async (t) => {
  const { env, user, requests, reviews, download } = studio(t)
  env.brief = 'SKIP | A tray of zircon crystals'
  env.images = Array(3).fill(image.toString('base64'))
  for (const url of ['/crystal.webp', '/missing.jpg', undefined]) {
    assert.equal(await saveArtwork(env, user, lesson, url), 'subject')
  }
  assert.equal(download.mock.callCount(), 2)
  assert.deepEqual(
    reviews.map((parts) => parts.length),
    [2, 1, 1, 1],
  )
  assert.equal(requests.length, 3)
  for (const { form } of requests) {
    assert.equal(new Uint8Array(await form.get('input_image_0').arrayBuffer())[5], 19)
    assert.equal(form.has('input_image_1'), false)
    assert.match(form.get('prompt'), /tray of zircon/)
  }
})

test('a skipped photo cannot carry its subject into the passage-only prompt', async (t) => {
  const { env, user, requests, reviews, inspections } = studio(t)
  env.brief = ['SKIP | An unrelated church', 'SKIP | A tray of zircon crystals']
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'subject')
  assert.equal(reviews.length, 2)
  assert.equal(reviews[1].length, 1)
  const prompt = requests[0].form.get('prompt')
  assert.match(prompt, /zircon crystals/)
  assert.doesNotMatch(prompt, /church/)
  assert.equal(inspections[0].length, 2)
  assert.doesNotMatch(inspections[0][0].text, /church|tray of zircon/)
})

test('a failed photo render retries with just the reading and style, never exposing a source photograph', async (t) => {
  const { env, user, requests, writes } = studio(t)
  env.images.unshift('invalid')
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'subject')
  assert.equal(requests.length, 2)
  assert.ok(requests[0].form.has('input_image_1'))
  assert.ok(!requests[1].form.has('input_image_1'))
  assert.equal(writes.length, 1)
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), undefined)
  assert.equal(writes.length, 1)
  assert.equal((await artworkResponse(env, user, { ...lesson, artwork: 'publisher' })).status, 404)
})

test('an unreviewed photo cannot displace the subject of the lesson', async (t) => {
  const { env, user, requests } = studio(t)
  env.brief = 'unusable'
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'subject')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].form.has('input_image_1'), false)
  assert.equal(new Uint8Array(await requests[0].form.get('input_image_0').arrayBuffer())[5], 19)
})

test('bad style input and an unavailable reviewer leave an adapted-title prompt, never raw metadata', async (t) => {
  const { env, user, requests } = studio(t)
  env.IMAGES.input = () => {
    throw new Error('unavailable')
  }
  env.brief = null
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'subject')
  assert.ok(!requests[0].form.has('input_image_0'))
  assert.match(requests[0].form.get('prompt'), /Secret of the Crystals/)
  assert.ok(!requests[0].form.get('prompt').includes(lesson.source_title))
})

test('a rejected cover is never stored and fidelity feedback keeps the subject photo for a closer redraw', async (t) => {
  const { env, user, requests, writes, inspections } = studio(t)
  const replacement = await readFile('public/heroes/science.webp')
  env.images.push(replacement.toString('base64'))
  env.verdicts = ['FIDELITY', 'PASS']
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'reference')
  assert.equal(inspections.length, 2)
  assert.equal(requests.length, 2)
  const retry = requests[1].form
  assert.match(retry.get('prompt'), /silhouette, proportions/)
  assert.equal(retry.get('width'), '1536')
  assert.equal(retry.get('height'), '672')
  assert.equal(retry.has('input_image_1'), true)
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].data, replacement)
  assert.equal(writes[0].options.customMetadata.render, '2')
  assert.equal(inspections[1][1].image_url.url, 'data:image/webp;base64,' + replacement.toString('base64'))
})

test('distorted figures are replaced by a passage-based still life and reviewed without the photo', async (t) => {
  const { env, user, requests, inspections } = studio(t)
  env.images.push((await readFile('public/heroes/science.webp')).toString('base64'))
  env.verdicts = ['DRAWING', 'PASS']
  assert.equal(await saveArtwork(env, user, lesson, '/crystal.webp'), 'subject')
  assert.match(requests[1].form.get('prompt'), /simpler still life/)
  assert.equal(requests[1].form.has('input_image_1'), false)
  assert.equal(inspections[1].length, 2)
})

test('a passage-only render is redrawn once, then a second rejection leaves the local fallback', async (t) => {
  const { env, user, requests, writes, inspections } = studio(t)
  env.images = Array(4).fill(image.toString('base64'))
  env.images[1] = (await readFile('public/heroes/science.webp')).toString('base64')
  env.verdicts = ['PRINT', 'LAYOUT', 'PASS']
  assert.equal(await saveArtwork(env, user, lesson), undefined)
  assert.equal(requests.length, 2)
  assert.equal(inspections.length, 2)
  assert.match(requests[1].form.get('prompt'), /parallel lines/)
  assert.equal(writes.length, 0)
})

test('a byte-identical rerun cannot reverse a rejection', async (t) => {
  const { env, user, inspections, writes } = studio(t)
  env.images = Array(2).fill(image.toString('base64'))
  env.verdicts = ['SUBJECT', 'PASS']
  assert.equal(await saveArtwork(env, user, lesson), undefined)
  assert.equal(inspections.length, 1)
  assert.equal(writes.length, 0)
})

test('malformed, truncated or unavailable review cannot approve a render, leak content or amplify retries', async (t) => {
  const { env, user, writes, requests } = studio(t)
  const logs = t.mock.method(console, 'warn', () => {})
  const privateData = 'secret-private-instruction'
  env.verdicts = ['PASS | ' + privateData, '__proto__', null, new Error(privateData), 'PASS']
  env.images = Array(8).fill(image.toString('base64'))
  for (let i = 0; i < 5; i++) {
    if (i === 4) env.finish = 'length'
    assert.equal(await saveArtwork(env, user, lesson), undefined)
  }
  assert.equal(writes.length, 0)
  assert.equal(requests.length, 5)
  assert.ok(!JSON.stringify(logs.mock.calls.map((c) => c.arguments)).includes(privateData))
})

test('wrong aspect, tiny and unsupported candidates cannot reach the critic or storage', async (t) => {
  const { env, user, writes, requests, inspections } = studio(t)
  env.images = Array(6).fill(image.toString('base64'))
  for (const info of [
    { width: 1024, height: 1024 },
    { width: 64, height: 28 },
    { format: 'image/svg+xml' },
  ]) {
    env.IMAGES.info = async () => info
    assert.equal(await saveArtwork(env, user, lesson), undefined)
  }
  assert.equal(requests.length, 6)
  assert.equal(inspections.length, 0)
  assert.equal(writes.length, 0)
})

test('an archive attempt is limited to a single screened render and cannot overwrite rejected artwork', async (t) => {
  const { env, user, writes, requests, inspections } = studio(t)
  env.images = Array(4).fill(image.toString('base64'))
  env.verdicts = ['SUBJECT', 'DRAWING', 'LAYOUT', 'PASS']
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(await saveArtwork(env, user, lesson, undefined, { background: true, attempt }), undefined)
    assert.equal(requests.length, attempt)
  }
  assert.equal(inspections.length, 3)
  assert.equal(new Set(requests.map((r) => r.form.get('prompt'))).size, 3)
  assert.equal(writes.length, 0)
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

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractArticle, feedEntries } from './connectors/extract.ts'
import { selectArticle } from './sources.ts'

test('unusable primary metadata does not mask a later editorial image', () => {
  for (const url of [
    '/brand/logo.png',
    '/assets/social-default.webp',
    '/images/%61vatar.png',
    '/widget.svg',
    'http://example.org/insecure.jpg',
    'https://127.0.0.1/photo.jpg',
    'https://user:pass@example.org/secret.jpg',
    'data:image/png;base64,ABC',
  ]) {
    const article = extractArticle(
      `<meta property="og:image" content="${url}">
       <meta name="twitter:image" content="//example.org/news/lead.jpg">
       <article><figure><img src="/other.jpg"></figure></article>`,
    )
    assert.equal(article.imageUrl, '//example.org/news/lead.jpg', url)
  }
})

test('a lead article figure wins over page furniture and unrelated images without changing the text', () => {
  const article = extractArticle(`
    <meta property="og:image" content="/logo.jpg">
    <main><img src="/teaser.jpg">
      <article>
        <img src="/small.png" height="1">
        <figure><img src="/assets/tracking.jpg"></figure>
        <figure><img src="/portrait.jpg" class="authorPhoto"></figure>
        <figure><img src="/v1.jpg" data-src="/placeholder.png" data-lazy-src="/church.webp" width="100%"></figure>
        <figure><img src="/second.jpg"></figure>
        <p>The ancient city stands on the coast.</p>
      </article>
    </main>`)
  assert.equal(article.imageUrl, '/church.webp')
  assert.equal(article.rawText, 'The ancient city stands on the coast.')
})

test('feed images prefer a full editorial photo and still accept a useful thumbnail', async () => {
  const rss = `<rss><channel><item><title>Football</title><link>https://www.bbc.com/sport/article</link>
    <media:thumbnail url="/thumb.jpg"/>
    <media:content medium="image" url="/blank.jpg"/>
    <media:content medium="image" url="/tiny.jpg" width="64"/>
    <media:content medium="image" url="/goal.jpg"/>
    </item><item><media:thumbnail url="/other.jpg"/></item></channel></rss>`
  assert.deepEqual(
    feedEntries(rss).map((entry) => entry.imageUrl),
    ['/goal.jpg', '/other.jpg'],
  )
  const requests = []
  const result = await selectArticle(
    { path_topic: 'Football' },
    [],
    60,
    { connector_id: 'bbc_sport' },
    async (url) => {
      requests.push(url)
      if (url.includes('/rss')) return new Response(rss)
      return new Response(`<article><img src="/gravatar/profile.jpg">
        <p>The team played the final on a sunny afternoon in London.</p></article>`)
    },
  )
  assert.equal(result.imageUrl, '/goal.jpg')
  assert.equal(requests.length, 2)
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { orderedConnectors, selectArticle, SourceError } from './sources.ts'
import { extractArticle, feedEntries, excerpt } from './connectors/extract.ts'
import { localTransport, publicAddresses } from './connectors/local.mts'
import { publicUrl } from './connectors/network.ts'
import { sourceSamples } from '../src/content/sourceSamples.ts'
import { wordPattern } from '../src/model.ts'

const science = { path_topic: 'Science & Nature', topic_tags: ['Science & Nature'] }
const article = 'A team of geologists visited the coast. They studied ancient rocks from a nearby mountain.'
const html =
  '<html><head><title>Rocks &amp; rivers</title>' +
  '<meta property="article:published_time" content="2025-04-20T08:25:00Z"></head>' +
  '<nav><p>Sign up to access archive articles.</p></nav><article><p>' +
  article.replace('geologists', '<strong>geologists</strong>') +
  '</p><aside><p>Special subscription deals this weekend!</p></aside>' +
  '<div class="ad-container"><p>A message from our sponsors.</p></div>' +
  '<p hidden>Invisible tracking instructions</p></article>' +
  '<script>console.log("do not read")</script><footer>Copyright</footer></html>'
const page = () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })

test('prioritization changes deterministic first-draw weight and hidden is never an automatic fallback', () => {
  const track = {
    ...science,
    source_preferences: { sciencedaily: 'prioritized', bbc: 'hidden' },
  }
  const draws = []
  for (let i = 0; i < 600; i++) {
    const ids = orderedConnectors(track, {}, () => (i + 0.5) / 600)
    assert.deepEqual([...ids].sort(), ['sciencedaily', 'smithsonian'])
    draws.push(ids[0])
  }
  assert.equal(draws.filter((id) => id === 'sciencedaily').length, 500)
  assert.deepEqual(orderedConnectors(track, { connector_id: 'bbc' }), [])
  assert.deepEqual(
    orderedConnectors(track, { replace: { connector_id: 'sciencedaily' } }, () => 0.5),
    ['smithsonian', 'sciencedaily'],
  )
  assert.ok(!orderedConnectors({ path_topic: 'Literature' }).includes('custom'))
  assert.deepEqual(orderedConnectors({ path_topic: 'Literature', topic_tags: ['Geography'] }).sort(), [
    'guardian',
    'unesco',
  ])
})

test('sports and regional news use the chosen feed even on a different learning path', async () => {
  const cases = [
    ['bbc_sport', 'Tennis', 'https://feeds.bbci.co.uk/sport/tennis/rss.xml', 'www.bbc.co.uk'],
    ['espn', 'Basketball', 'https://www.espn.com/espn/rss/nba/news?edition=us', 'www.espn.com'],
    ['sky', 'US News', 'https://feeds.skynews.com/feeds/rss/us.xml', 'news.sky.com'],
    ['cnbc', 'Business', 'https://www.cnbc.com/id/10001147/device/rss/rss.html', 'www.cnbc.com'],
    ['nasa', 'Space', 'https://science.nasa.gov/feed/', 'science.nasa.gov'],
    ['aljazeera', 'World News', 'https://www.aljazeera.com/xml/rss/all.xml', 'www.aljazeera.com'],
    ['bbc', 'Europe', 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', 'www.bbc.com'],
    ['guardian', 'Formula 1', 'https://www.theguardian.com/sport/formulaone/rss', 'www.theguardian.com'],
    [
      'sciencedaily',
      'Climate',
      'https://www.sciencedaily.com/rss/earth_climate/climate.xml',
      'www.sciencedaily.com',
    ],
  ]
  for (const [connector_id, topic, feed, host] of cases) {
    const track = { ...science, topic_tags: [topic] }
    assert.ok(orderedConnectors(track).includes(connector_id), topic)
    const requested = []
    const url = 'https://' + host + '/latest'
    const result = await selectArticle(track, [], 70, { connector_id }, async (target) => {
      requested.push(target)
      if (target === url) return page()
      return new Response(
        '<rss><channel><item><title>Story</title><link>' + url + '</link></item></channel></rss>',
      )
    })
    assert.deepEqual(requested, [feed, url])
    assert.equal(result.topic, topic)
    assert.equal(result.connector_id, connector_id)
    assert.equal(result.sourceUrl, url)
  }
  const sports = { ...science, topic_tags: ['Football'], source_preferences: { guardian: 'hidden' } }
  assert.deepEqual(orderedConnectors(sports).sort(), ['bbc_sport', 'espn'])
})

test('no matching or explicitly hidden sources fail before contacting the network', async () => {
  const blocked = {
    ...science,
    source_preferences: {
      sciencedaily: 'hidden',
      bbc: 'hidden',
      smithsonian: 'hidden',
      custom: 'hidden',
    },
  }
  let requests = 0
  for (const options of [
    {},
    { connector_id: 'bbc' },
    { custom: { text: article } },
    { custom: { url: 'https://example.org' } },
  ]) {
    await assert.rejects(
      selectArticle(blocked, [], 70, options, () => requests++),
      (error) => error instanceof SourceError && error.status === 409,
    )
  }
  assert.equal(requests, 0)
})

test('curated sources keep a supported track topic on both downloaded and fallback readings', async () => {
  for (const [connector_id, path_topic, topic_tags, expected] of [
    ['unesco', 'History & Archaeology', [], 'History & Archaeology'],
    ['unesco', 'History & Archaeology', ['Geography'], 'Geography'],
    ['unesco', 'Geography', ['Everyday Culture', 'Geography'], 'Geography'],
    ['acropolis', 'Everyday Culture', undefined, 'Everyday Culture'],
    ['acropolis', 'History & Archaeology', ['Geography', 'Everyday Culture'], 'Everyday Culture'],
    ['acropolis', 'Technology', ['World News'], 'History & Archaeology'],
  ]) {
    const track = { path_topic, topic_tags }
    const fetched = await selectArticle(track, [], 80, { connector_id }, async () => page())
    assert.equal(fetched.topic, expected)
    assert.equal(fetched.rawText, article)
    const fallback = await selectArticle(
      track,
      [fetched.sourceUrl],
      80,
      { connector_id, replace: { source_url: fetched.sourceUrl } },
      async () => new Response(null, { status: 403 }),
    )
    assert.equal(fallback.topic, expected)
    assert.notEqual(fallback.sourceUrl, fetched.sourceUrl)
    assert.ok(fallback.rawText)
  }
})

test('short public readings retain source context without expanding pasted text', async () => {
  const first = await selectArticle(
    science,
    [],
    8,
    { custom: { url: 'https://example.org/story' } },
    async () => page(),
  )
  assert.equal(first.rawText, article)
  const previous = ['https://example.org/first']
  const museum = await selectArticle(science, previous, 8, { connector_id: 'acropolis' }, async () => page())
  assert.equal(museum.rawText, article)
  const custom = await selectArticle(science, previous, 8, { custom: { text: article } })
  assert.equal(custom.rawText, 'A team of geologists visited the coast.')
})

test('article extraction strips chrome, filters ads, and keeps complete sentences', () => {
  assert.deepEqual(extractArticle(html), {
    title: 'Rocks & rivers',
    rawText: article,
    publishedAt: '2025-04-20T08:25:00.000Z',
  })
  assert.equal(excerpt(article, 8), 'A team of geologists visited the coast.')
  assert.equal(excerpt(article, 50), article)
  assert.equal(excerpt('明日は晴れです。空がきれいです。', 5), '明日は晴れです。')
  assert.equal(excerpt('This is Dr. Cole and her team at work.', 6), 'This is Dr. Cole and her…')
})

test('guest connectors include exact word lookups, sentence translations, cloze and practice data', () => {
  assert.deepEqual(sourceSamples.map((s) => s.connector_id).sort(), [
    'bbc',
    'bbc_sport',
    'gutenberg',
    'sciencedaily',
  ])
  for (const lesson of sourceSamples) {
    const tokens = lesson.paragraphs.flatMap((p) => p.text.match(wordPattern))
    assert.deepEqual(
      tokens,
      lesson.words.map((w) => w.word_surface),
    )
    assert.deepEqual(
      lesson.word_translations.en,
      lesson.words.map((w) => w.contextual_translation),
    )
    for (const word of lesson.words) {
      assert.equal(word.cloze_sentence.replace('____', word.word_surface), word.source_sentence)
      assert.ok(lesson.sentence_translations.en[word.source_sentence])
      assert.ok(word.literal_translation && word.lemma && word.morphology_note && word.contextual_translation)
    }
    assert.ok(lesson.words.some((w) => w.source_sentence === lesson.shadow))
    assert.equal(lesson.questions.length, 3)
    assert.equal(lesson.bridges.length, 2)
    assert.ok(lesson.questions.every((q) => q.options[q.answer]))
  }
})

test('Atom handles alternate links and encoded summaries', () => {
  const atom =
    '<feed><entry><title>Rocks &amp; rivers</title>' +
    '<link rel="self" href="https://example.org/feed"/><link rel="alternate" href="https://example.org/page"/>' +
    '<updated>2025-04-20T08:25:00Z</updated><summary>&lt;p&gt;' +
    article +
    '&lt;/p&gt;</summary></entry></feed>'
  assert.deepEqual(feedEntries(atom), [
    {
      link: 'https://example.org/page',
      title: 'Rocks & rivers',
      summary: article,
      publishedAt: '2025-04-20T08:25:00.000Z',
    },
  ])
})

test('RSS swaps avoid current, tracking aliases, past articles and off-publisher destinations', async () => {
  const links = [
    'https://example.org/external',
    'https://www.sciencedaily.com/last',
    'https://www.sciencedaily.com/current?utm_source=feed',
    'https://www.sciencedaily.com/new',
  ]
  const xml =
    '<rss><channel>' +
    links
      .map(
        (url) =>
          '<item><title><![CDATA[Geology]]></title><link>' +
          url +
          '</link>' +
          '<description><![CDATA[<p>' +
          article +
          '</p>]]></description></item>',
      )
      .join('') +
    '</channel></rss>'
  const requests = []
  const transport = async (url) => {
    requests.push(url)
    return url.endsWith('.xml') ? new Response(xml) : new Response(null, { status: 403 })
  }
  const replace = { connector_id: 'sciencedaily', source_url: 'https://www.sciencedaily.com/current/' }
  const result = await selectArticle(
    science,
    [links[1]],
    80,
    { connector_id: 'sciencedaily', replace },
    transport,
  )
  assert.deepEqual(requests, ['https://www.sciencedaily.com/rss/earth_climate.xml', links[3]])
  assert.equal(result.sourceUrl, links[3])
  assert.equal(result.topic, 'Science & Nature')
  assert.equal(result.rawText, article)
  assert.equal(result.title, 'Geology')
})

test('raw text needs no URL, network, or persistent preference mutation', async () => {
  const result = await selectArticle(science, [], 50, { custom: { text: article } })
  assert.equal(result.sourceUrl, '')
  assert.equal(result.connector_id, 'custom')
  assert.equal(result.rawText, article)
  for (const custom of [
    {},
    { text: 'x' },
    { text: 'a'.repeat(50001) },
    { text: article, url: 'https://example.org/' },
  ])
    await assert.rejects(selectArticle(science, [], 70, { custom }), { status: 400 })
})

test('custom requests follow public redirects manually, preserve attribution and check every hop', async () => {
  const requested = []
  const url = 'https://example.org/story'
  const result = await selectArticle(science, [], 75, { custom: { url } }, async (target, init) => {
    requested.push(target)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.headers.Authorization, undefined)
    return target === url ? new Response(null, { status: 302, headers: { location: '/final' } }) : page()
  })
  assert.deepEqual(requested, [url, 'https://example.org/final'])
  assert.equal(result.sourceName, 'example.org')
  assert.equal(result.sourceUrl, requested[1])
  assert.equal(result.rawText, article)
  assert.equal(result.title, 'Rocks & rivers')
  assert.equal(result.publishedAt, '2025-04-20T08:25:00.000Z')
  await assert.rejects(
    selectArticle(
      science,
      [],
      75,
      { custom: { url } },
      async () => new Response(null, { status: 302, headers: { location: 'http://localhost/' } }),
    ),
    { status: 400 },
  )
  await assert.rejects(selectArticle(science, [], 75, { custom: { url }, replace: { source_url: url } }), {
    status: 409,
  })
  await assert.rejects(
    selectArticle(
      science,
      [],
      75,
      { custom: { url } },
      async () => new Response('pdf', { headers: { 'content-type': 'application/pdf' } }),
    ),
    { status: 422 },
  )
})

test('URL guard rejects private, credentialed and non-web destinations, including mixed DNS answers', () => {
  for (const input of [
    'http://127.0.0.1/',
    'https://[::1]/',
    'https://user:pw@example.org/',
    'ftp://example.org/',
    'https://internal.local/',
    'https://example.org:7000/',
    'https://10.0.0.1/',
    'http://localhost',
  ])
    assert.throws(() => publicUrl(input), { status: 400 })
  const allowed = [{ address: '1.1.1.1' }, { address: '2606:4700:4700::1111' }]
  assert.equal(publicAddresses(allowed), true)
  for (const address of ['127.0.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', '192.168.1.1', 'fd00::1'])
    assert.equal(publicAddresses([...allowed, { address }]), false)
})

test('literature starts at the prose and skips headings, contents, and the licence', async () => {
  const body = 'Alice was beginning to get very tired of sitting by her sister on the bank.'
  const text = 'Contents\nCHAPTER I\n' + body + '\n*** END OF THE PROJECT GUTENBERG EBOOK ***\nLicence'
  const result = await selectArticle(
    science,
    [],
    80,
    { connector_id: 'gutenberg' },
    async () => new Response(text),
  )
  assert.equal(result.rawText, body)
  assert.equal(result.sourceUrl, 'https://www.gutenberg.org/ebooks/11')
  assert.equal(result.topic, 'Literature')
})

// Opt in to the networked checks with PILAR_LIVE=1. No account or API keys required.
test(
  'live editorial feeds, an article URL and a Gutenberg text return attributed reading material',
  { skip: process.env.PILAR_LIVE !== '1', timeout: 60000 },
  async (t) => {
    const cases = [
      [{ connector_id: 'sciencedaily' }, 'www.sciencedaily.com'],
      [{ connector_id: 'bbc' }, 'www.bbc.co.uk'],
      [{ custom: { url: 'https://science.nasa.gov/moon/facts/' } }, 'science.nasa.gov'],
      [{ connector_id: 'gutenberg' }, 'www.gutenberg.org'],
    ]
    for (const [options, host] of cases) {
      const result = await selectArticle(science, [], 95, options, localTransport)
      const hostname = new URL(result.sourceUrl).hostname
      assert.ok(hostname === host || (host === 'www.bbc.co.uk' && hostname === 'www.bbc.com'))
      assert.ok(result.title && result.sourceName && result.rawText.length > 40)
      assert.doesNotMatch(result.rawText, /<\/?(?:script|p|a|div)\b|Project Gutenberg License/i)
      if (options.custom) assert.match(result.rawText, /Moon/i)
      if (options.connector_id === 'gutenberg') assert.match(result.rawText, /Alice/)
      t.diagnostic(result.sourceName + ' · ' + result.title + ' · ' + result.sourceUrl)
    }
  },
)

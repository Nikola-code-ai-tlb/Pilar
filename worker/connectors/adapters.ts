import { readings } from '../../src/content/readings.ts'
import {
  connectors,
  type ConnectorId,
  type SourceArticle,
  type SourceOptions,
  topics,
  type Track,
} from '../../src/model.ts'
import { clean, excerpt, extractArticle, feedEntries } from './extract.ts'
import { articleKey, download, publicUrl, publisherUrl, SourceError, type Transport } from './network.ts'

export type Context = {
  track: Track
  // Most recent first, with a separate hard exclusion for the swapped lesson.
  previous: string[]
  options: SourceOptions
  transport?: Transport
}

export interface ContentConnector {
  fetch(context: Context): Promise<SourceArticle>
}

const feeds = {
  smithsonian: {
    hosts: ['www.smithsonianmag.com'],
    sections: {
      'History & Archaeology': 'https://www.smithsonianmag.com/rss/history/',
      'Science & Nature': 'https://www.smithsonianmag.com/rss/science-nature/',
      'Everyday Culture': 'https://www.smithsonianmag.com/rss/arts-culture/',
    },
  },
  sciencedaily: {
    hosts: ['www.sciencedaily.com'],
    sections: {
      'Science & Nature': 'https://www.sciencedaily.com/rss/earth_climate.xml',
      'History & Archaeology': 'https://www.sciencedaily.com/rss/fossils_ruins/archaeology.xml',
      Technology: 'https://www.sciencedaily.com/rss/computers_math.xml',
      Climate: 'https://www.sciencedaily.com/rss/earth_climate/climate.xml',
      Health: 'https://www.sciencedaily.com/rss/health_medicine.xml',
      Space: 'https://www.sciencedaily.com/rss/space_time.xml',
    },
  },
  bbc: {
    hosts: ['www.bbc.co.uk', 'www.bbc.com'],
    sections: {
      'World News': 'https://feeds.bbci.co.uk/news/world/rss.xml',
      Europe: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml',
      Business: 'https://feeds.bbci.co.uk/news/business/rss.xml',
      Politics: 'https://feeds.bbci.co.uk/news/politics/rss.xml',
      Health: 'https://feeds.bbci.co.uk/news/health/rss.xml',
      'Science & Nature': 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
      Technology: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
      'Everyday Culture': 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml',
    },
  },
  bbc_sport: {
    hosts: ['www.bbc.co.uk', 'www.bbc.com'],
    sections: {
      Sports: 'https://feeds.bbci.co.uk/sport/rss.xml',
      Football: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
      Basketball: 'https://feeds.bbci.co.uk/sport/basketball/rss.xml',
      Tennis: 'https://feeds.bbci.co.uk/sport/tennis/rss.xml',
      'Formula 1': 'https://feeds.bbci.co.uk/sport/formula1/rss.xml',
    },
  },
  espn: {
    hosts: ['www.espn.com'],
    sections: {
      Sports: 'https://www.espn.com/espn/rss/news?edition=us',
      Football: 'https://www.espn.com/espn/rss/soccer/news?edition=us',
      Basketball: 'https://www.espn.com/espn/rss/nba/news?edition=us',
      Tennis: 'https://www.espn.com/espn/rss/tennis/news?edition=us',
      'Formula 1': 'https://www.espn.com/espn/rss/f1/news?edition=us',
    },
  },
  sky: {
    hosts: ['news.sky.com'],
    sections: {
      'World News': 'https://feeds.skynews.com/feeds/rss/world.xml',
      'US News': 'https://feeds.skynews.com/feeds/rss/us.xml',
      Business: 'https://feeds.skynews.com/feeds/rss/business.xml',
      Politics: 'https://feeds.skynews.com/feeds/rss/politics.xml',
    },
  },
  nasa: {
    hosts: ['www.nasa.gov', 'science.nasa.gov'],
    sections: { Space: 'https://science.nasa.gov/feed/' },
  },
  cnbc: {
    hosts: ['www.cnbc.com'],
    sections: { Business: 'https://www.cnbc.com/id/10001147/device/rss/rss.html' },
  },
  aljazeera: {
    hosts: ['www.aljazeera.com'],
    sections: { 'World News': 'https://www.aljazeera.com/xml/rss/all.xml' },
  },
  guardian: {
    hosts: ['www.theguardian.com'],
    sections: {
      'World News': 'https://www.theguardian.com/world/rss',
      Literature: 'https://www.theguardian.com/books/rss',
      Technology: 'https://www.theguardian.com/technology/rss',
      Geography: 'https://www.theguardian.com/travel/rss',
      Europe: 'https://www.theguardian.com/world/europe-news/rss',
      'US News': 'https://www.theguardian.com/us-news/rss',
      Politics: 'https://www.theguardian.com/politics/rss',
      Business: 'https://www.theguardian.com/business/rss',
      Climate: 'https://www.theguardian.com/environment/climate-crisis/rss',
      Sports: 'https://www.theguardian.com/sport/rss',
      Football: 'https://www.theguardian.com/football/rss',
      Basketball: 'https://www.theguardian.com/sport/basketball/rss',
      Tennis: 'https://www.theguardian.com/sport/tennis/rss',
      'Formula 1': 'https://www.theguardian.com/sport/formulaone/rss',
    },
  },
} satisfies {
  [C in (typeof connectors)[number] as Exclude<C['id'], 'custom' | 'gutenberg' | 'unesco' | 'acropolis'>]: {
    hosts: string[]
    sections: Record<C['tags'][number], string>
  }
}

const sourceInfo = (id: ConnectorId) => connectors.find((c) => c.id === id)!
const noFresh = () =>
  new SourceError(
    409,
    'No different article is available. Choose another source or broaden the topic filters.',
  )

function isReplacement(url: string, options: SourceOptions) {
  return !!options.replace?.source_url && articleKey(url) === articleKey(options.replace.source_url)
}

function sectionUrl(sections: Record<string, string>, track: Track) {
  const tags = track.topic_tags?.length ? track.topic_tags : [track.path_topic]
  const matching = tags.filter((tag) => Object.hasOwn(sections, tag))
  if (!matching.length) return Object.values(sections)[0]
  return sections[matching[Math.floor(Math.random() * matching.length)]]
}

async function readPage(link: string, context: Context, hosts?: string[]) {
  const page = await download(link, 'article', hosts, context.transport)
  const sourceUrl = page.url
  const isText = page.mime === 'text/plain' && !/<(?:html|body|article|p|main|h1)[\s>]/i.test(page.text)
  const result = isText
    ? { title: '', rawText: clean(page.text), publishedAt: null, imageUrl: undefined }
    : extractArticle(page.text)
  if (result.rawText.length < 35 || !/\p{L}/u.test(result.rawText))
    throw new SourceError(422, 'No readable body was found. Paste the article text instead.')
  return { ...result, sourceUrl }
}

// Finite catalogues rotate the least recently read work after a full cycle.
// Never repeat the edition the user just asked to replace.
function catalogue<T extends { sourceUrl: string }>(items: T[], context: Context) {
  const candidates = items.filter((item) => !isReplacement(item.sourceUrl, context.options))
  const age = (item: T) => context.previous.indexOf(articleKey(item.sourceUrl))
  const fresh = candidates.filter((item) => age(item) < 0)
  return fresh.length ? fresh : candidates.sort((a, b) => age(b) - age(a))
}

type EditorialId = keyof typeof feeds | 'unesco' | 'acropolis'

export class EditorialFeedConnector implements ContentConnector {
  readonly id: EditorialId
  constructor(id: EditorialId) {
    this.id = id
  }

  async fetch(context: Context): Promise<SourceArticle> {
    const { track, transport, options, previous } = context
    const connector_id = this.id
    const connector = sourceInfo(connector_id)
    const sourceName = connector.title
    if (connector_id === 'unesco' || connector_id === 'acropolis') {
      // Curated articles have no feed section. Prefer the track path within
      // the selected filters, with a supported default for an explicit override.
      const matches = track.topic_tags?.filter((t) => connector.tags.some((tag) => tag === t))
      const available = matches?.length ? matches : connector.tags
      const topic = available.find((t) => t === track.path_topic) ?? available[0]
      const collection = readings
        .filter((r) => r.connector_source === sourceName)
        .map((r) => ({ sourceUrl: r.source_url, title: r.source_title, paragraphs: r.paragraphs }))
      const work = catalogue(collection, context)[0]
      if (!work) throw noFresh()
      // Both museums and heritage sites can block automated visits. In that
      // case use Pilar's own attributed synopsis of the *same* publication.
      const { sourceUrl, title } = work
      const page = await readPage(sourceUrl, context, [new URL(sourceUrl).hostname]).catch(() => null)
      const rawText = page?.rawText || work.paragraphs.map((p) => p.translation).join(' ')
      return { connector_id, topic, sourceName, sourceUrl, title, rawText, imageUrl: page?.imageUrl, publishedAt: page?.publishedAt ?? null }
    }

    const feed = feeds[connector_id]
    const feedUrl = sectionUrl(feed.sections, track)
    const topic = topics.find((t) => (feed.sections as Record<string, string>)[t] === feedUrl)
    const rss = await download(feedUrl, 'feed', [new URL(feedUrl).hostname], transport)
    let attempts = 0
    for (const item of feedEntries(rss.text)) {
      if (!item.title || !item.link || !URL.canParse(item.link, rss.url)) continue
      let sourceUrl: string
      try {
        const url = publicUrl(new URL(item.link, rss.url).href, feed.hosts)
        sourceUrl = publisherUrl(url)
      } catch {
        continue
      }
      if (previous.includes(articleKey(sourceUrl)) || isReplacement(sourceUrl, options)) continue
      // Cap expensive article requests even for a feed full of inaccessible links.
      const page = ++attempts <= 2 ? await readPage(sourceUrl, context, feed.hosts).catch(() => null) : null
      if (page && (previous.includes(articleKey(page.sourceUrl)) || isReplacement(page.sourceUrl, options)))
        continue
      const rawText = page?.rawText || item.summary
      if (rawText.length < 45) continue
      return {
        connector_id,
        topic,
        title: item.title,
        imageUrl: page?.imageUrl || item.imageUrl,
        sourceName,
        sourceUrl,
        rawText,
        publishedAt: item.publishedAt || page?.publishedAt || null,
      }
    }
    throw noFresh()
  }
}

// Stable opening anchors avoid adapting Gutenberg's catalogue, credits or
// licence text. Each selected title links to the publisher's reading page.
const works = [
  [11, 'Alice’s Adventures in Wonderland', 'Alice was beginning'],
  [1022, 'Walking', 'I wish to speak a word'],
  [35, 'The Time Machine', 'The Time Traveller (for so'],
  [1661, 'The Adventures of Sherlock Holmes', 'To Sherlock Holmes she'],
  [120, 'Treasure Island', 'Squire Trelawney'],
  [1342, 'Pride and Prejudice', 'It is a truth universally'],
  [98, 'A Tale of Two Cities', 'It was the best of times'],
  [84, 'Frankenstein', 'You will rejoice to hear'],
] as const

export class LiteratureConnector implements ContentConnector {
  async fetch(context: Context): Promise<SourceArticle> {
    const books = works.map(([id, title, anchor]) => ({
      title,
      anchor,
      sourceUrl: 'https://www.gutenberg.org/ebooks/' + id,
      textUrl: 'https://www.gutenberg.org/cache/epub/' + id + '/pg' + id + '.txt',
    }))
    for (const work of catalogue(books, context).slice(0, 2)) {
      const result = await download(work.textUrl, 'book', ['www.gutenberg.org'], context.transport).catch(
        () => null,
      )
      if (!result) continue
      const text = clean(result.text.split(/\*{3} END OF (?:THIS|THE) PROJECT GUTENBERG/i)[0])
      const start = text.indexOf(work.anchor)
      if (start === -1) continue
      const rawText = text
        .slice(start, start + 16000)
        .replace(/\[Illustration[^\]]*\]/gi, '')
        .replace(/_/g, '')
      return {
        connector_id: 'gutenberg',
        topic: 'Literature',
        title: work.title,
        sourceName: sourceInfo('gutenberg').title,
        sourceUrl: work.sourceUrl,
        publishedAt: null,
        rawText,
      }
    }
    throw new SourceError(502, 'Project Gutenberg is unavailable. Try a different source.')
  }
}

export class CustomUrlConnector implements ContentConnector {
  async fetch(context: Context): Promise<SourceArticle> {
    const input = context.options.custom
    const url = typeof input?.url === 'string' ? input.url.trim() : ''
    const text = typeof input?.text === 'string' ? input.text.trim() : ''
    if (!!text === !!url) throw new SourceError(400, 'Provide either one article URL or a text snippet.')
    if (text) {
      if (text.length > 50000 || clean(text).length < 20 || !/\p{L}/u.test(text))
        throw new SourceError(400, 'Paste 20 to 50,000 characters of readable text.')
      const rawText = /<(?:p|article|body|html)[\s>]/i.test(text) ? extractArticle(text).rawText : clean(text)
      if (rawText.length < 20) throw new SourceError(400, 'Please paste the article body as plain text.')
      const title = rawText.length > 85 ? rawText.slice(0, 82).trimEnd() + '…' : rawText
      return {
        connector_id: 'custom',
        sourceName: 'Pasted text',
        sourceUrl: '',
        title,
        rawText,
        publishedAt: null,
      }
    }
    if (isReplacement(url, context.options)) throw noFresh()
    const page = await readPage(url, context)
    if (isReplacement(page.sourceUrl, context.options)) throw noFresh()
    const sourceName = new URL(page.sourceUrl).hostname.replace(/^www\./, '')
    return { ...page, title: page.title || sourceName, sourceName, connector_id: 'custom' }
  }
}

export function adaptExcerpt(article: SourceArticle, maxWords: number) {
  const rawText = excerpt(article.rawText, maxWords)
  if (!rawText || !/\p{L}/u.test(rawText)) throw new SourceError(422, 'No readable excerpt was found.')
  return { ...article, rawText }
}

import { DomUtils, Parser, parseDocument } from 'htmlparser2'
import { publicUrl } from './network.ts'

export const clean = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\u200b\uFEFF]/gu, '')
    .trim()

function isoDate(value?: string) {
  const time = Date.parse(value ?? '')
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

/** Keep the beginning of the article intact and prefer whole sentences. */
export function excerpt(raw: string, maxWords: number) {
  const text = clean(raw.slice(0, 16000))
  const budget = Math.max(1, Math.min(500, Math.floor(maxWords)))
  const words = new Intl.Segmenter(undefined, { granularity: 'word' })
  let boundary = text.length
  let count = 0
  for (const word of words.segment(text)) {
    if (word.isWordLike && ++count > budget) {
      boundary = word.index
      break
    }
  }
  if (boundary === text.length) return text
  const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' })
  let end = 0
  for (const sentence of sentences.segment(text)) {
    const next = sentence.index + sentence.segment.length
    if (next > boundary) break
    if (!/\b(?:Dr|Mr|Mrs|Ms|Prof|St)\.\s*$/.test(sentence.segment)) end = next
  }
  // For a long opening sentence, make truncation explicit.
  return end
    ? text.slice(0, end).trim()
    : text
        .slice(0, boundary)
        .trim()
        .replace(/[,;:–—-]$/, '') + '…'
}

const ignored = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'nav',
  'header',
  'footer',
  'aside',
  'figcaption',
  'form',
  'button',
  'dialog',
  'menu',
  'audio',
  'video',
  'address',
])
const nuisance =
  /(?:^|[\s_-])(?:ad|ads|advert(?:ising|isement)?|banner|byline|caption|comments?|cookie|copyright|footer|menu|nav|newsletter|promo|recommendations?|related|share|sidebar|social|sponsored|subscribe|toolbar)(?:[\s_-]|$)/i
const boilerplate =
  /^(?:advertisement|all rights reserved|skip to |read (?:more|also)|continue reading|subscribe\b|sign (?:up|in)\b|share (?:this|the)|follow us|click here|accept all cookies|image credit|photo(?:graph)?(?: by|:)|©)/i
const articleRegion =
  /\b(?:article[-_]?body|story[-_]?body|entry[-_]?content|body[-_]?copy|post[-_]?content|text[-_]block)\b/i

const decoration =
  /(?:^|[\s/_.-])(?:logos?|avatars?|icons?|favicon|pixel|tracking|tracker|beacon|placeholder|spacer|blank|default|headshots?|gravatar|byline|1x1)(?:[\s/_.-]|$)/i
const tooSmall = (a: Record<string, string>) => Number(a.width) < 128 || Number(a.height) < 70

// Skip unusable suggestions before they can mask a later photo. Keep relative
// paths intact for the downloader, which enforces the actual publisher hosts.
function imageCandidate(value?: string) {
  const link = value?.trim()
  if (!link || link.length > 4096 || link.startsWith('#')) return ''
  try {
    const url = publicUrl(new URL(link, 'https://article.example.org/').href)
    if (url.protocol !== 'https:' || /\.(?:gif|svg|ico|avif)$/i.test(url.pathname)) return ''
    return decoration.test(decodeURIComponent(url.pathname)) ? '' : link
  } catch {
    return ''
  }
}

/**
 * Parse text events only. No script execution, DOM insertion, resource loads
 * or entity resolution outside the document. Prefer article paragraphs to
 * unrelated page chrome. Pages without a semantic article can still use <p>.
 */
export function extractArticle(html: string) {
  const stack: { skip: boolean; figure: boolean; rank: number; name: string }[] = []
  const paragraphs: string[][] = [[], [], []]
  let socialImage = '',
    leadImage = '',
    leadRank = 0
  let title = '',
    heading = '',
    socialTitle = '',
    date = '',
    fallback = '',
    current = ''
  let inParagraph = false
  const parser = new Parser({
    onopentag(name, a) {
      const parent = stack.at(-1)
      if (stack.length > 160) throw new Error('Article markup too deeply nested')
      const markers = [a.id, a.class, a.role, a.itemprop, a['data-component']].join(' ')
      const skip =
        !!parent?.skip ||
        ignored.has(name) ||
        (!['html', 'body', 'main', 'article'].includes(name) && nuisance.test(markers)) ||
        a.hidden !== undefined ||
        a['aria-hidden'] === 'true' ||
        /display:\s*none/i.test(a.style ?? '')
      const rank =
        name === 'article' || a.id === 'text' || articleRegion.test(markers)
          ? 2
          : name === 'main' || a.role === 'main'
            ? 1
            : 0
      const figure = name === 'figure' || !!parent?.figure
      stack.push({ skip, figure, rank: Math.max(parent?.rank ?? 0, rank), name })
      if (skip) return
      if (name === 'img' && parent?.rank && !socialImage) {
        // An article figure outranks a generic image earlier in <main>.
        const score = parent.rank * 2 + Number(figure)
        if (
          score > leadRank &&
          !tooSmall(a) &&
          !/(?:logo|avatar|icon|pixel|tracking|author)/i.test(markers) &&
          !decoration.test(markers)
        ) {
          const photo =
            imageCandidate(a['data-src']) ||
            imageCandidate(a['data-lazy-src']) ||
            imageCandidate(a['data-original']) ||
            imageCandidate(a.src)
          if (photo) {
            leadImage = photo
            leadRank = score
          }
        }
      }
      if (figure) return
      if (name === 'meta') {
        const field = a.property || a.name || a.itemprop
        if (field === 'og:title' && a.content) socialTitle = a.content
        if (!socialImage && /^(?:og:image(?::(?:secure_)?url)?|twitter:image(?::src)?)$/i.test(field))
          socialImage = imageCandidate(a.content)
        if (['article:published_time', 'datePublished', 'pubdate', 'date'].includes(field) && a.content)
          date = a.content
      }
      if (name === 'time' && !date && a.datetime) date = a.datetime
      if (name === 'p') {
        current = ''
        inParagraph = true
      }
      if (name === 'br' && inParagraph) current += ' '
      if (['p', 'br', 'div', 'section', 'h1', 'h2', 'h3', 'li'].includes(name) && fallback.length < 20000)
        fallback += '\n'
    },
    ontext(data) {
      const parent = stack.at(-1)
      if (parent?.skip || parent?.figure) return
      if (parent?.name === 'title') title += data
      else if (parent?.name === 'h1') heading += data
      else {
        if (inParagraph) current += data
        if (fallback.length < 20000) fallback += data
      }
    },
    onclosetag(name) {
      const element = stack.pop()
      if (!element || element.skip || element.figure || name !== 'p') return
      inParagraph = false
      const value = clean(current)
      if (value.length >= 15 && !boilerplate.test(value)) paragraphs[element.rank].push(value)
    },
  })
  parser.end(html)
  const chunks =
    paragraphs.reverse().find((parts) => parts.length) ??
    fallback
      .split('\n')
      .map(clean)
      .filter((value) => value.length >= 15 && !boilerplate.test(value))
  return {
    title: clean(socialTitle || heading || title).slice(0, 300),
    ...((socialImage || leadImage) && { imageUrl: socialImage || leadImage }),
    publishedAt: isoDate(date),
    rawText: [...new Set(chunks)].join('\n'),
  }
}

export function feedEntries(xml: string) {
  const doc = parseDocument(xml, { xmlMode: true, lowerCaseTags: true, lowerCaseAttributeNames: true })
  return DomUtils.findAll((el) => el.name === 'item' || el.name === 'entry', doc.children)
    .slice(0, 50)
    .map((item) => {
      const elements = DomUtils.getChildren(item).filter((child) => 'attribs' in child)
      const field = (tag: string) => {
        const el = elements.find((e) => e.name === tag)
        return el ? DomUtils.textContent(el).trim() : ''
      }
      const atomLink = elements.find(
        (e) => e.name === 'link' && e.attribs.href && (!e.attribs.rel || e.attribs.rel === 'alternate'),
      )
      const snippet = field('content:encoded') || field('content') || field('description') || field('summary')
      const title = field('title').replace(/<[^>]+>/g, ' ')
      let photo = '',
        thumbnail = ''
      for (const { name, attribs } of elements) {
        if (tooSmall(attribs)) continue
        if (name === 'media:thumbnail') thumbnail ||= imageCandidate(attribs.url)
        if (
          (name === 'media:content' && attribs.medium === 'image') ||
          (['media:content', 'enclosure'].includes(name) && attribs.type?.startsWith('image/'))
        ) {
          photo = imageCandidate(attribs.url)
          if (photo) break
        }
      }
      const imageUrl = photo || thumbnail
      return {
        title: clean(title).slice(0, 300),
        ...(imageUrl && { imageUrl }),
        link: atomLink?.attribs.href || field('link') || field('guid'),
        publishedAt: isoDate(field('pubdate') || field('published') || field('dc:date') || field('updated')),
        summary: extractArticle(snippet.slice(0, 16000)).rawText,
      }
    })
}

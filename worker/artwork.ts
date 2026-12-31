import { Buffer } from 'node:buffer'
import type { ConnectorId, Lesson } from '../src/model.ts'
import { publicUrl, type Transport } from './connectors/network.ts'

export const artworkKey = (user: string, id: string) => user + '/' + id + '/cover'
const limit = 2 * 1024 * 1024
const cdns: Partial<Record<ConnectorId, string[]>> = {
  bbc: ['ichef.bbci.co.uk'],
  bbc_sport: ['ichef.bbci.co.uk'],
  guardian: ['i.guim.co.uk', 'media.guim.co.uk'],
  espn: ['a.espncdn.com', 'a1.espncdn.com', 'a2.espncdn.com', 'a3.espncdn.com', 'a4.espncdn.com'],
  cnbc: ['image.cnbcfm.com'],
  sky: ['e3.365dm.com', 'e0.365dm.com'],
  smithsonian: ['th-thumbnailer.cdn-si-edu.com'],
  unesco: ['whc.unesco.org'],
  nasa: ['images-assets.nasa.gov', 'science.nasa.gov'],
}

function rasterType(bytes: Uint8Array) {
  if (bytes.length < 512 || bytes.length > limit) return
  const startsWith = (...signature: number[]) => signature.every((b, i) => bytes[i] === b)
  if (startsWith(255, 216, 255)) return 'image/jpeg'
  if (startsWith(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png'
  if (startsWith(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp'
}

// Fetch only during creation. Do not expose readers' IPs, cookies or browsing history
// to image hosts. Workers enforce publicly routed fetches, Node uses pinned DNS.
export async function publisherImage(
  lesson: Pick<Lesson, 'source_url' | 'connector_id'>,
  link: string,
  transport?: Transport,
) {
  if (!lesson.source_url || !link || link.length > 4096 || (!transport && !('HTMLRewriter' in globalThis)))
    return
  const page = publicUrl(lesson.source_url)
  const hosts =
    lesson.connector_id === 'custom' ? undefined : [page.hostname, ...(cdns[lesson.connector_id!] || [])]
  let url = publicUrl(new URL(link, page).href, hosts)
  const signal = AbortSignal.timeout(4000)
  const headers = {
    Accept: 'image/jpeg,image/png,image/webp',
    'User-Agent': 'Pilar/1.0 personal language reader',
  }
  for (let hop = 0; hop <= 2; hop++) {
    if (
      url.protocol !== 'https:' ||
      /(?:^|[/_.-])(?:logo|icon|avatar|placeholder|pixel|default)(?:[/_.-]|$)/i.test(url.pathname)
    )
      return
    const res = await (transport || fetch)(url.href, { signal, headers, redirect: 'manual' })
    const location = res.headers.get('location')
    if (location && [301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel()
      url = publicUrl(new URL(location, url).href, hosts)
      continue
    }
    const mime = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if (
      !res.ok ||
      !res.body ||
      !mime ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(mime) ||
      Number(res.headers.get('content-length')) > limit
    ) {
      await res.body?.cancel()
      return
    }
    let count = 0
    const chunks = []
    for await (const chunk of res.body) {
      count += chunk.byteLength
      if (count > limit) return
      chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks)
    if (rasterType(bytes) === mime) return { bytes, mime }
    return
  }
}

export type CoverLesson = Pick<
  Lesson,
  'id' | 'title' | 'translation' | 'source_url' | 'connector_id' | 'source_topic'
>

async function illustrate(ai: Ai, lesson: CoverLesson) {
  // Use the adapted titles only. The source title can be a verbatim private snippet.
  const topic = [lesson.source_topic, lesson.translation, lesson.title]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 300)
  const response = await ai.run(
    '@cf/black-forest-labs/flux-1-schnell',
    {
      prompt:
        'An editorial copperplate engraving for a language textbook. Illustrate one concrete object or place central to the topic ' +
        JSON.stringify(topic) +
        '. A single horizontal vignette filling the image width, centered in the middle half of the page. Detailed indigo crosshatching and stippled shadows, one pale mauve sun behind the silhouette. White paper with narrow side margins. Calm and family friendly. Objects and landscapes only. No text, people, logos, borders or photographs.',
      steps: 4,
    },
    { signal: AbortSignal.timeout(12000) },
  )
  if (!response.image || response.image.length > Math.ceil(limit / 3) * 4) return
  const bytes = Buffer.from(response.image, 'base64')
  const mime = rasterType(bytes)
  if (mime) return { bytes, mime }
}

// An image outage should never discard a successfully narrated reading.
export async function saveArtwork(
  env: Env,
  user: string,
  lesson: CoverLesson,
  link?: string,
): Promise<Lesson['artwork']> {
  try {
    const photo = link ? await publisherImage(lesson, link).catch(() => undefined) : undefined
    const cover = photo ?? (await illustrate(env.AI, lesson))
    if (!cover) return
    await env.AUDIO.put(artworkKey(user, lesson.id), cover.bytes, {
      httpMetadata: { contentType: cover.mime },
    })
    return photo ? 'publisher' : 'generated'
  } catch {
    console.warn(JSON.stringify({ event: 'illustration_unavailable' }))
  }
}

export async function artworkResponse(env: Env, user: string, lesson: Lesson) {
  const file = lesson.artwork && (await env.AUDIO.get(artworkKey(user, lesson.id)))
  const mime = file?.httpMetadata?.contentType
  if (!file || !mime || !['image/jpeg', 'image/png', 'image/webp'].includes(mime))
    return new Response(null, { status: 404 })
  return new Response(file.body, {
    headers: {
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=3600',
      Vary: 'Authorization',
    },
  })
}

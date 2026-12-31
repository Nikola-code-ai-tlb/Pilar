import { publicUrl, SourceError } from '../../src/article-url.ts'
export { publicUrl, SourceError }

/** One HTTP request. The caller, never the transport, handles redirects. */
export type Transport = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string>; redirect: 'manual' },
) => Promise<Response>

export function publisherUrl(url: URL) {
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|at_|fbclid|gclid|mc_cid|mc_eid|ref_src)/i.test(key)) url.searchParams.delete(key)
  }
  url.searchParams.sort()
  return url.href
}

/** Compare issue URLs independently of tracking codes and text fragments. */
export function articleKey(input: string) {
  if (!URL.canParse(input)) return input
  return publisherUrl(new URL(input)).replace(/\/$/, '')
}

const byteLimit = { feed: 650_000, article: 1_200_000, book: 180_000 }

async function readText(response: Response, limit: number) {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (limit > 0) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value.subarray(0, limit), { stream: true })
      limit -= value.byteLength
    }
    return text + decoder.decode()
  } finally {
    await reader.cancel().catch(() => {})
  }
}

/**
 * Configured publishers are restricted to their own domains, including feed
 * entries and every redirect. Only the custom adapter accepts other domains.
 * In Node those requests require the DNS-pinned local transport. Production
 * Workers use public Internet fetch, without bindings or caller credentials.
 */
export async function download(
  input: string,
  kind: keyof typeof byteLimit,
  hosts?: readonly string[],
  transport?: Transport,
) {
  let url = publicUrl(input, hosts)
  if (!hosts && !transport && !('HTMLRewriter' in globalThis))
    throw new SourceError(503, 'Custom URL fetching is unavailable here. Paste the article text instead.')
  const request = transport ?? fetch
  const signal = AbortSignal.timeout(7500)
  const headers = {
    'User-Agent': 'Pilar/1.0 personal language reader',
    Accept:
      kind === 'feed'
        ? 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/plain'
        : 'text/html, application/xhtml+xml, text/plain',
  }
  for (let hop = 0; hop <= 3; hop++) {
    const response = await request(url.href, { headers, redirect: 'manual', signal })
    const mime = response.headers.get('content-type')?.split(';')[0].toLowerCase().trim() ?? ''
    const next = response.headers.get('location')
    if (next && [301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel()
      url = publicUrl(new URL(next, url.href).href, hosts)
      continue
    }
    if (
      !response.ok ||
      !response.body ||
      (mime &&
        !['text/html', 'text/plain', 'application/xhtml+xml'].includes(mime) &&
        !(kind === 'feed' && /(?:\/|\+)xml$/.test(mime)))
    ) {
      await response.body?.cancel()
      throw new SourceError(
        422,
        'This page did not return a readable article. Try another URL or paste its text.',
      )
    }
    return { url: url.href, mime, text: await readText(response, byteLimit[kind]) }
  }
  throw new SourceError(422, 'Too many redirects. Paste a direct link to the article.')
}

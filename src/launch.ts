import { isAvailable } from './languages.ts'
import { levels, type Level } from './model.ts'

type SponsorArticle = {
  title: string
  level: Level
  paragraphs: string[]
  translations?: Record<string, string[]>
}

function sponsorArticles(raw: string): Record<string, SponsorArticle> {
  if (!raw) return {}
  const invalid = new Error('Invalid VITE_SPONSOR_ARTICLES. Use supported languages and aligned paragraphs.')
  const record = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && !!v && !Array.isArray(v)
  const plain = (v: unknown, max: number) =>
    typeof v === 'string' && v.trim() && v.length <= max && !/[<>\r\n]/.test(v)
  const lines = (v: unknown): v is string[] =>
    Array.isArray(v) && v.length > 0 && v.length <= 8 && v.every((line) => plain(line, 1200))
  let articles: unknown
  try {
    articles = JSON.parse(raw)
  } catch {
    throw invalid
  }
  if (!record(articles) || !Object.keys(articles).length) throw invalid
  for (const [code, article] of Object.entries(articles)) {
    if (
      !isAvailable(code) ||
      !record(article) ||
      Object.keys(article).some((key) => !['title', 'level', 'paragraphs', 'translations'].includes(key)) ||
      !plain(article.title, 120) ||
      !levels.some((level) => level === article.level) ||
      !lines(article.paragraphs)
    )
      throw invalid
    if (article.translations === undefined) continue
    if (!record(article.translations)) throw invalid
    for (const [target, text] of Object.entries(article.translations)) {
      if (
        !isAvailable(target) ||
        target === code ||
        !lines(text) ||
        text.length !== article.paragraphs.length
      )
        throw invalid
    }
  }
  return articles as Record<string, SponsorArticle>
}

// Public, build-time settings. The Worker verifies Plus before allowing extra requests.
export function launchSettings(env: Record<string, string | undefined>) {
  function setting(key: string, max = 200) {
    const value = env[key]?.trim() ?? ''
    if (value.length > max || /[\r\n]/.test(value)) throw new Error('Invalid ' + key)
    return value
  }
  function https(key: string, host?: string, prefix = '/') {
    const value = setting(key, 500)
    if (!value) return ''
    const url = URL.canParse(value) && new URL(value)
    if (
      !url ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      (host &&
        (url.hostname !== host ||
          !url.pathname.startsWith(prefix) ||
          url.pathname === prefix ||
          url.search ||
          url.hash))
    )
      throw new Error('Invalid ' + key)
    return url.href
  }
  const auth = https('VITE_NEON_AUTH_URL')
  if (auth && (new URL(auth).search || new URL(auth).hash)) throw new Error('Invalid VITE_NEON_AUTH_URL')
  const billing = setting('VITE_BILLING') === 'true'
  const google = setting('VITE_GOOGLE_AUTH') === 'true'
  if (!auth && (billing || google)) throw new Error('Memberships and Google require VITE_NEON_AUTH_URL.')
  const checkout = https('VITE_SUPPORT_CHECKOUT', 'buy.stripe.com')
  const portal = https('VITE_SUPPORT_PORTAL', 'billing.stripe.com', '/p/login/')
  const price = setting('VITE_SUPPORT_MONTHLY_PRICE', 24)
  if (billing && (checkout || portal || price))
    throw new Error('Remove legacy support links before enabling account billing.')
  if (checkout && (!portal || !price))
    throw new Error('Monthly support needs both a displayed price and a billing portal.')
  const name = setting('VITE_SPONSOR_NAME', 50)
  const message = setting('VITE_SPONSOR_MESSAGE', 120)
  const url = https('VITE_SPONSOR_URL')
  const articles = sponsorArticles(setting('VITE_SPONSOR_ARTICLES', 24000))
  if ((name || message || url || Object.keys(articles).length) && !(name && message && url))
    throw new Error('Set all three sponsor fields or leave them all blank.')
  const contact = setting('VITE_CONTACT_EMAIL', 160)
  if (contact && !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact))
    throw new Error('Invalid VITE_CONTACT_EMAIL')
  const site = https('VITE_PILAR_ORIGIN')
  return {
    connected: !!auth,
    google,
    billing,
    checkout,
    portal,
    price,
    contact,
    origin: site ? new URL(site).origin : '',
    sponsor: name ? { name, message, url, articles } : null,
  }
}

export const launch = launchSettings(import.meta.env ?? {})

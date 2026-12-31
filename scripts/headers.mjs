import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { loadEnv } from 'vite'

// Each prerendered route has its own inline bootstrap, which changes on each build.
export function assetHeaders(html, endpoint) {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(([, body]) => body)
    .filter(Boolean)
    .map((body) => "'sha256-" + createHash('sha256').update(body).digest('base64') + "'")
  const connect = ["'self'"]
  if (endpoint) {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw new Error('Expected a public HTTPS Auth endpoint.')
    connect.push(url.origin)
  }
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' " + [...new Set(scripts)].join(' '),
    'connect-src ' + connect.join(' '),
  ]
  return [
    '/*',
    '  Content-Security-Policy: ' + policy.join('; '),
    '  Referrer-Policy: no-referrer',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n')
}

if (import.meta.main) {
  const pages = await Promise.all(
    ['index', 'privacy'].map((name) => readFile('dist/client/' + name + '.html', 'utf8')),
  )
  const env = loadEnv('production', process.cwd(), 'VITE_NEON_AUTH_URL')
  await writeFile('dist/client/_headers', assetHeaders(pages.join('\n'), env.VITE_NEON_AUTH_URL?.trim()))
}

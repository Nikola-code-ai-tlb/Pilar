export class SourceError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'SourceError'
    this.status = status
  }
}

const invalidUrl = () =>
  new SourceError(400, 'Use a public article URL without credentials or a custom port.')

export function publicUrl(input: string, allowedHosts?: readonly string[]) {
  if (typeof input !== 'string' || input.length > 4096 || !URL.canParse(input)) throw invalidUrl()
  const url = new URL(input)
  const host = url.hostname
  // Parse first so encoded hostnames and unusual forms of numeric IPs are canonical.
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    host.length > 253 ||
    !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/i.test(host) ||
    host.split('.').some((part) => !part || part.length > 63 || part.startsWith('-') || part.endsWith('-')) ||
    /\.(localhost|local|localdomain|home|lan|internal|arpa|invalid|onion|test)$/i.test(host) ||
    (allowedHosts && !allowedHosts.includes(host))
  )
    throw invalidUrl()
  url.hash = ''
  return url
}

export const productionOrigin = 'https://hellopilar.com'
export const workersOrigin = 'https://pilar.nikolamarkovic-idea.workers.dev'

const productionHosts = new Set([
  new URL(productionOrigin).hostname,
  'www.hellopilar.com',
  new URL(workersOrigin).hostname,
])

export function isProductionHost(url: URL) {
  return productionHosts.has(url.hostname.replace(/\.$/, ''))
}

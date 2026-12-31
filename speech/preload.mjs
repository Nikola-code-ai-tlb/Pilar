import { createHash } from 'node:crypto'
import synthesize from '@echogarden/espeak-ng-emscripten'

// Compact MCP deployments carry the runtime and license in the ZIP. Only the
// public voice data is fetched on cold start, with no lesson text or credentials.
const file = '@echogarden/espeak-ng-emscripten@0.3.5/espeak-ng.data'
const sha256 = 'f7f8eff5685c709db9dae81e88a0e0556867d60514f7308ae99e0579369397b5'

export default async function preload() {
  for (const base of ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/']) {
    try {
      const response = await fetch(base + file, { redirect: 'error', signal: AbortSignal.timeout(12000) })
      if (!response.ok) continue
      const data = await response.arrayBuffer()
      if (
        data.byteLength !== 24014553 ||
        createHash('sha256').update(new Uint8Array(data)).digest('hex') !== sha256
      )
        continue
      return synthesize({ getPreloadedPackage: () => data })
    } catch {
      // Retry the same pinned asset from the second CDN.
    }
  }
  throw new Error('Speech voice data unavailable')
}

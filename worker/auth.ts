import { createRemoteJWKSet, jwtVerify } from 'jose'
import { ApiError } from './database.ts'

// Reuse the validated branch's public key set across requests. The configured
// branch URL alone determines where keys are fetched, never a token header.
let cached: { url: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined

function branchKeys(base: string) {
  if (!URL.canParse(base)) throw new ApiError(503, 'Sign-in is not configured.')
  const url = new URL(base)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw new ApiError(503, 'Sign-in is not configured.')
  url.pathname = url.pathname.replace(/\/+$/, '') + '/.well-known/jwks.json'
  if (cached?.url !== url.href) cached = { url: url.href, keys: createRemoteJWKSet(url) }
  return { keys: cached.keys, origin: url.origin }
}

export async function authenticate(env: Env, request: Request): Promise<string> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token) throw new ApiError(401, 'Please sign in.')
  const { keys, origin } = branchKeys(env.NEON_AUTH_URL)
  try {
    // Managed Better Auth signs JWTs with Ed25519. Both claims use the auth
    // origin, while the key endpoint includes the database and /auth path.
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['EdDSA'],
      issuer: origin,
      audience: origin,
      requiredClaims: ['sub', 'exp', 'iat'],
      maxTokenAge: '15m',
    })
    if (
      typeof payload.sub !== 'string' ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(payload.sub) ||
      (payload.id !== undefined && payload.id !== payload.sub) ||
      payload.banned === true
    )
      throw new Error('Invalid account')
    return payload.sub
  } catch {
    throw new ApiError(401, 'Please sign in again.')
  }
}

import { createAuthClient } from '@neon/auth'
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters'
import { decodeJwt } from 'jose'
import { launch } from './launch'

const endpoint = import.meta.env.VITE_NEON_AUTH_URL?.trim()
const auth =
  endpoint && !import.meta.env.SSR
    ? createAuthClient(endpoint, {
        adapter: BetterAuthReactAdapter({ fetchOptions: { credentials: 'include' } }),
      })
    : null

export type Session = { user: { id: string; email: string; emailVerified?: boolean } }
export const accountsEnabled = !!auth
export const googleEnabled = accountsEnabled && launch.google
export const useSession = auth?.useSession ?? (() => ({ data: null, isPending: false, error: null }))

function client() {
  if (!auth) throw new Error('Sign-in is unavailable.')
  return auth
}

// This is a consistency check on the client. Only the Worker verifies the
// signature and authorizes access. A different tab may have changed accounts
// between getSession() and /token.
function belongsTo(token: string | undefined, userId: string) {
  if (!token || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return false
  try {
    return decodeJwt(token).sub === userId
  } catch {
    return false
  }
}

export async function accessToken(expectedUser?: string) {
  // Neon adds the signed JWT to its cached session. Never send the opaque
  // Better Auth session credential to a Worker as a bearer token.
  const account = client()
  const { data: session } = await account.getSession()
  if (!session?.user || (expectedUser && session.user.id !== expectedUser)) {
    account.$store.notify('$sessionSignal')
    throw new Error('Your session changed. Please sign in again.')
  }
  if (session.user.emailVerified === false) {
    account.$store.notify('$sessionSignal')
    throw new Error('Verify your email to open your library.')
  }
  const jwt = session.session.token
  if (belongsTo(jwt, session.user.id)) return jwt
  const { data } = await account.$fetch<{ token: string }>('/token')
  if (data && belongsTo(data.token, session.user.id)) return data.token
  throw new Error('Sign in again to access your lessons.')
}

export async function signOut() {
  try {
    const { error } = await client().signOut()
    if (error) throw error
  } catch {
    throw new Error('Could not sign out. Check your connection and try again.')
  }
}

export async function signInWithGoogle() {
  if (!googleEnabled) throw new Error('Google sign-in is unavailable.')
  // Let the managed adapter perform the redirect and verifier exchange. Never
  // pass along user-supplied destinations, invite parameters or fragments.
  const reader = location.origin + '/?reader=1'
  const { data, error } = await client().signIn.social({
    provider: 'google',
    callbackURL: reader + '&auth=google',
    errorCallbackURL: reader + '&auth=google-error',
  })
  if (error) throw error
  if (!data?.url) throw new Error('Missing Google redirect.')
}

// Neon may return a Better Auth error or throw a normalized error with the
// original provider code nested inside it. Keep raw provider messages private.
function failure(error: unknown) {
  const e = error as { code?: string; status?: number; error?: { code?: string; status?: number } }
  return { code: e?.error?.code ?? e?.code, status: e?.error?.status ?? e?.status }
}

class MissingSession extends Error {}

export function accountError(error: unknown, fallback = 'Could not reach your account. Please try again.') {
  if (error instanceof MissingSession) return 'Enable cookies for Pilar, then sign in again.'
  const { code, status } = failure(error)
  if (status === 429 || code === 'TOO_MANY_ATTEMPTS')
    return 'Too many attempts. Wait a few minutes and try again.'
  switch (code) {
    case 'invalid_credentials':
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_PASSWORD':
    case 'USER_NOT_FOUND':
    case 'user_not_found':
      return 'Incorrect email or password. Please try again.'
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
    case 'user_already_exists':
      return 'Could not create this account. Try signing in or resetting your password.'
    case 'PASSWORD_TOO_SHORT':
    case 'PASSWORD_TOO_LONG':
    case 'weak_password':
      return 'Choose a password with 8 to 128 characters.'
    case 'INVALID_OTP':
    case 'OTP_EXPIRED':
      return 'That code is invalid or expired. Try again or request a new code.'
    default:
      return fallback
  }
}

// This version of the React adapter omits the OTP plugin from its public types.
async function emailCode(path: string, body: Record<string, string>) {
  const { data, error } = await client().$fetch<{ token?: string }>('/email-otp/' + path, {
    method: 'POST',
    body,
  })
  if (error) throw error
  return data
}

export function sendCode(email: string, reset: boolean) {
  return reset
    ? emailCode('request-password-reset', { email })
    : emailCode('send-verification-otp', { email, type: 'email-verification' })
}

export function resetPassword(email: string, otp: string, password: string) {
  return emailCode('reset-password', { email, otp, password })
}

function verifyEmail(email: string, otp: string) {
  return emailCode('verify-email', { email, otp })
}

// A reader who already has a session does not need to submit a password again.
// The OTP response may omit a token. Bypass both the Neon adapter's in-memory
// cache and the session cookie cache before notifying the React session hook.
export async function verifySessionEmail(email: string, code: string) {
  await verifyEmail(email, code)
  const account = client()
  const { data } = await account.getSession({
    query: { disableCookieCache: true },
    fetchOptions: { headers: { 'X-Force-Fetch': 'true' } },
  })
  if (data?.user) account.$store.notify('$sessionSignal')
}

export async function openAccount(email: string, password: string, signUp: boolean, code?: string) {
  const account = client()
  if (code) {
    const result = await verifyEmail(email, code)
    if (result.token) {
      account.$store.notify('$sessionSignal')
      return confirmSession()
    }
  }
  try {
    const result =
      signUp && !code
        ? await account.signUp.email({ email, password, name: email.split('@')[0] })
        : await account.signIn.email({ email, password })
    if (result.error) throw result.error
    if (!result.data.token) return 'verify'
  } catch (error) {
    const { code } = failure(error)
    if (code !== 'email_not_confirmed' && code !== 'EMAIL_NOT_VERIFIED') throw error
    await sendCode(email, false)
    return 'verify'
  }
  return confirmSession()
}

// The sign-in response alone doesn't guarantee the browser kept the cookie.
// Let useSession remount the workspace only once a session exists.
async function confirmSession() {
  const { data } = await client().getSession()
  if (!data?.user) throw new MissingSession()
  return 'signed-in'
}

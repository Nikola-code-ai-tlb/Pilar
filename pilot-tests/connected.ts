import { test as base, expect } from '@playwright/test'
import { lessons } from '../src/content'
import type { Track } from '../src/model'

export const user = { id: '00000000-0000-4000-8000-000000000001', email: 'learner@example.test' }
export const password = 'only-for-these-tests'
export const session = { user, session: { userId: user.id, token: 'opaque-session-credential' } }
export const testToken = (sub: string) =>
  'mock.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.signature'
export const jwt = testToken(user.id)
export const track: Track = {
  id: '00000000-0000-4000-8000-000000000002',
  target_lang: 'ru',
  known_langs: ['en'],
  baseline_cefr: 'A2',
  path_topic: 'History & Archaeology',
  goal_spec: 'Read articles in Russian',
  architectural_order: 'doric',
  total_goal_days: 60,
  cron_schedule: { time: '08:00', timezone: 'UTC', minutes: 12 },
}

type Pilot = {
  account: 'guest' | 'new' | 'existing' | 'unverified'
  googleAccount: 'new' | 'existing'
  verifyOnSignup: boolean
  paused: boolean
  deliveryError: string
  requests: unknown[]
}

// Exercise the real browser auth adapter. Never reach Stripe, the sponsor, a live
// Auth endpoint, the local generator or Vite's proxy to a potentially connected Worker.
export const test = base.extend<{ pilot: Pilot }>({
  pilot: [
    async ({ context, baseURL }, use) => {
      const state: Pilot = {
        account: 'guest',
        googleAccount: 'existing',
        verifyOnSignup: true,
        paused: false,
        deliveryError: '',
        requests: [],
      }
      let currentPassword = password
      let removal = false
      let activeTrack = track
      let resetRequested = false
      const unexpected: string[] = []
      await context.route('**/*', async (route) => {
        const request = route.request()
        const { origin, pathname } = new URL(request.url())
        const method = request.method()
        if (origin === 'https://auth.example.test') {
          const headers = {
            'access-control-allow-origin': baseURL!,
            'access-control-allow-credentials': 'true',
          }
          if (pathname === '/neondb/auth/get-session') {
            const verifier = new URL(request.url()).searchParams.get('neon_auth_session_verifier')
            if (verifier === 'test-verifier') state.account = state.googleAccount
            if (state.account === 'guest') return route.fulfill({ headers, json: null })
            return route.fulfill({
              headers: { ...headers, 'access-control-expose-headers': 'set-auth-jwt', 'set-auth-jwt': jwt },
              json: { ...session, user: { ...user, emailVerified: state.account !== 'unverified' } },
            })
          }
          if (method === 'POST' && pathname === '/neondb/auth/sign-in/social') {
            const body = request.postDataJSON()
            expect(body).toMatchObject({
              provider: 'google',
              callbackURL: baseURL + '/?reader=1&auth=google',
              errorCallbackURL: baseURL + '/?reader=1&auth=google-error',
            })
            return route.fulfill({
              headers,
              json: { redirect: true, url: body.callbackURL + '&neon_auth_session_verifier=test-verifier' },
            })
          }
          if (method === 'POST' && pathname === '/neondb/auth/email-otp/send-verification-otp') {
            expect(request.postDataJSON()).toEqual({ email: user.email, type: 'email-verification' })
            return route.fulfill({ headers, json: { success: true } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/sign-up/email') {
            expect(request.postDataJSON()).toMatchObject({ email: user.email, password })
            if (state.verifyOnSignup) return route.fulfill({ headers, json: { token: null, user } })
            state.account = 'new'
            return route.fulfill({ headers, json: { token: session.session.token, user } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/email-otp/verify-email') {
            if (request.postDataJSON().otp !== '123456')
              return route.fulfill({ headers, status: 400, json: { code: 'INVALID_OTP' } })
            expect(request.postDataJSON()).toMatchObject({ email: user.email, otp: '123456' })
            state.account = 'new'
            return route.fulfill({ headers, json: { token: session.session.token, user } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/sign-in/email') {
            const body = request.postDataJSON()
            expect(body.email).toBe(user.email)
            if (body.password !== currentPassword)
              return route.fulfill({
                headers,
                status: 401,
                json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Internal provider details' },
              })
            state.account = 'existing'
            return route.fulfill({ headers, json: { token: session.session.token, user, redirect: false } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/sign-out') {
            state.account = 'guest'
            return route.fulfill({ headers, json: { success: true } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/email-otp/request-password-reset') {
            expect(request.postDataJSON()).toEqual({ email: user.email })
            resetRequested = true
            return route.fulfill({ headers, json: { success: true } })
          }
          if (method === 'POST' && pathname === '/neondb/auth/email-otp/reset-password') {
            const body = request.postDataJSON()
            expect(resetRequested).toBe(true)
            expect(body.email).toBe(user.email)
            if (body.otp !== '654321')
              return route.fulfill({
                headers,
                status: 400,
                json: { code: 'INVALID_OTP', message: 'Internal provider details' },
              })
            currentPassword = body.password
            resetRequested = false
            return route.fulfill({ headers, json: { success: true } })
          }
        }
        if (origin === baseURL) {
          if (!/^\/(api|__pilar)\//.test(pathname)) return route.continue()
          expect(state.account).not.toBe('guest')
          expect(state.account).not.toBe('unverified')
          expect(request.headers().authorization).toBe('Bearer ' + jwt)
          if (pathname === '/api/account/deletion') {
            if (method === 'POST') {
              expect(request.postDataJSON()).toEqual({ confirmation: 'DELETE' })
              removal = true
            } else if (method === 'DELETE') removal = false
            else expect(method).toBe('GET')
            return route.fulfill({ json: { pending: removal } })
          }
          if (method === 'POST' && pathname === '/api/reports') {
            state.requests.push(request.postDataJSON())
            return route.fulfill({ json: { reported: true } })
          }
          if (method === 'POST' && pathname === '/api/tracks') {
            activeTrack = request.postDataJSON().track
            state.account = 'existing'
            return route.fulfill({
              status: 201,
              json: { track: activeTrack, lesson: { ...lessons[0], track_id: activeTrack.id } },
            })
          }
          if (method === 'GET' && pathname === '/api/allowance') {
            return route.fulfill({ json: { used: 1, limit: 5, upgrade: false } })
          }
          if (method === 'GET' && pathname === '/api/state') {
            const existing = state.account === 'existing'
            return route.fulfill({
              json: {
                tracks: existing ? [{ ...activeTrack, paused: state.paused }] : [],
                lessons: existing ? [{ ...lessons[0], track_id: activeTrack.id }] : [],
                dictionary: [],
                history: [],
              },
            })
          }
          if (method === 'POST' && pathname === '/api/delivery') {
            const body = request.postDataJSON()
            state.requests.push(body)
            if (state.deliveryError)
              return route.fulfill({ status: 409, json: { error: state.deliveryError } })
            state.paused = body.paused
            return route.fulfill({ json: { track: { ...track, paused: state.paused } } })
          }
        }
        unexpected.push(method + ' ' + origin + pathname)
        await route.abort()
      })
      await use(state)
      expect(unexpected).toEqual([])
    },
    { auto: true },
  ],
})

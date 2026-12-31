import { SourceError } from '../src/article-url.ts'
import { ApiError, claim } from './database.ts'

type Lease = NonNullable<Awaited<ReturnType<typeof claim>>>
type Stop = 'empty' | 'batch_limit' | 'time_limit' | 'daily_limit' | 'claim_failed'

// Leave room for the final publications and cleanup within the cron invocation.
const maxTracks = 4
const concurrency = 2
const claimWindowMs = 8 * 60_000

function failureReason(error: unknown) {
  if (error instanceof SourceError) return 'source'
  if (error instanceof ApiError && error.status === 403) return 'account'
  if (error instanceof ApiError && error.status === 409) return 'conflict'
  if (error instanceof Error && error.message === 'database_unavailable') return 'database'
  if (error instanceof Error && error.message.startsWith('speech_')) return 'speech'
  return 'generation'
}

export async function runSchedule(env: Env, deliver: (track: Lease) => Promise<void>) {
  const started = Date.now()
  const active = new Set<Promise<void>>()
  let claimed = 0
  let failed = 0
  let stop: Stop = 'batch_limit'

  async function attempt(track: Lease) {
    try {
      await deliver(track)
    } catch (error) {
      // Publication may have committed. Leave the lease to expire before retrying.
      failed++
      console.error(JSON.stringify({ event: 'delivery_failed', reason: failureReason(error) }))
    }
  }

  // Each claim reserves a generation and starts its lease. Claim only for an open
  // slot, and never take an extra lease just to measure outstanding work.
  while (claimed < maxTracks) {
    if (active.size >= concurrency) await Promise.race(active)
    if (Date.now() - started >= claimWindowMs) {
      stop = 'time_limit'
      break
    }
    let track
    try {
      track = await claim(env)
    } catch (error) {
      stop = error instanceof ApiError && error.status === 429 ? 'daily_limit' : 'claim_failed'
      break
    }
    if (!track) {
      stop = 'empty'
      break
    }
    claimed++
    const work = attempt(track).finally(() => {
      active.delete(work)
    })
    active.add(work)
  }
  await Promise.all(active)

  const summary = JSON.stringify({
    event: 'delivery_run',
    claimed,
    delivered: claimed - failed,
    failed,
    stop,
    duration_ms: Date.now() - started,
  })
  if (stop === 'claim_failed' || failed) console.error(summary)
  else if (stop !== 'empty') console.warn(summary)
  else console.log(summary)
  if (stop === 'claim_failed') throw new Error('delivery_claim_failed')
}

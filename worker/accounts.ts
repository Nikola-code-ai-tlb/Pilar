import { ApiError, query } from './database.ts'

// An otherwise valid JWT may predate an account ban, removal or verification requirement.
export async function requireVerified(env: Env, user: string) {
  const [active] = await query(
    env,
    (sql) => sql`
    select 1 from neon_auth."user"
    where id = ${user} and "emailVerified" is true and banned is not true`,
  )
  if (!active) throw new ApiError(403, 'Sign in with a verified email address to use Pilar.')
}

export async function deletion(env: Env, user: string, action: 'status' | 'request' | 'cancel') {
  if (action === 'request') {
    await query(
      env,
      (sql) => sql`
      insert into pilar.deletion_requests(user_id) values (${user})
      on conflict do nothing`,
    )
    return { pending: true }
  }
  if (action === 'cancel') {
    await query(env, (sql) => sql`delete from pilar.deletion_requests where user_id = ${user}`)
    return { pending: false }
  }
  const rows = await query(env, (sql) => sql`select 1 from pilar.deletion_requests where user_id = ${user}`)
  return { pending: rows.length > 0 }
}

export async function reportLesson(env: Env, user: string, lesson: string, reason: string) {
  if (!['accuracy', 'translation', 'quiz', 'audio', 'inappropriate'].includes(reason))
    throw new ApiError(400, 'Choose a problem to report.')
  const [reported] = await query(
    env,
    (sql) => sql`
    insert into pilar.lesson_reports(user_id,lesson_id,reason)
    select user_id,id,${reason} from pilar.lessons
      where user_id = ${user} and id = ${lesson} and available_at <= now()
    on conflict (user_id,lesson_id) do update set reason = excluded.reason
    returning 1`,
  )
  if (!reported) throw new ApiError(404, 'Lesson unavailable.')
  return { reported: true }
}

// Lease one page per tick. A failed or truncated batch is retried from the
// beginning of the remaining prefix. Only removed identities are eligible.
export async function cleanAudio(env: Env) {
  const [owner] = await query<{ user_id: string }>(
    env,
    (sql) => sql`
    update pilar.audio_cleanup set attempts = attempts + 1, retry_at = now() + interval '30 minutes'
    where user_id = (
      select q.user_id from pilar.audio_cleanup q where retry_at <= now()
      and not exists (select 1 from neon_auth."user" where id = q.user_id)
      order by retry_at limit 1 for update skip locked
    ) returning user_id`,
  )
  if (!owner) return
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(owner.user_id))
    throw new Error('invalid_audio_owner')
  const prefix = owner.user_id + '/'
  const page = await env.AUDIO.list({ prefix, limit: 500 })
  const keys = page.objects.map((object) => object.key)
  if (keys.some((key) => !key.startsWith(prefix))) throw new Error('invalid_audio_key')
  if (keys.length) await env.AUDIO.delete(keys)
  if (!page.truncated)
    await query(env, (sql) => sql`delete from pilar.audio_cleanup where user_id = ${owner.user_id}`)
  console.log(JSON.stringify({ event: 'audio_cleanup', removed: keys.length, complete: !page.truncated }))
}

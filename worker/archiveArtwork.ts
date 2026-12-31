import { artworkKey, saveArtwork, type CoverLesson } from './artwork.ts'
import { query } from './database.ts'

type Job = CoverLesson & { user_id: string; image_url: string | null; attempts: number }

// Work on an explicitly selected set of historical editions. Never reserve a
// learner request, move the schedule, or replace a previously published cover.
export async function refreshArchivedCovers(env: Env) {
  const jobs = await query<Job>(
    env,
    (sql) => sql`
    with due as (
      select q.user_id,q.lesson_id from pilar.archive_artwork q
      join pilar.lessons l on (l.user_id,l.id)=(q.user_id,q.lesson_id)
      where q.retry_at <= now() and q.attempts < 3 and l.available_at <= now()
        and not (l.content ? 'artwork')
        and not exists(select from pilar.deletion_requests d where d.user_id=q.user_id)
      order by q.retry_at,q.lesson_id limit 10 for update of q skip locked
    )
    update pilar.archive_artwork q set attempts=q.attempts+1, retry_at=now()+interval '15 minutes'
    from due join pilar.lessons l on (l.user_id,l.id)=(due.user_id,due.lesson_id)
    where (q.user_id,q.lesson_id)=(due.user_id,due.lesson_id)
    returning q.user_id,q.image_url,q.attempts,l.id,l.connector_id,l.source_url,
      l.content->>'source_topic' as source_topic, l.content->>'translation' as translation,
      l.content->>'title' as title`,
  )
  async function processJob(job: Job) {
    const url = job.connector_id === 'custom' ? undefined : (job.image_url ?? undefined)
    const artwork = await saveArtwork(env, job.user_id, job, url)
    if (!artwork) return
    const [updated] = await query(
      env,
      (sql) => sql`
      with saved as (
        update pilar.lessons l set content=l.content || jsonb_build_object('artwork',${artwork}::text)
        from pilar.archive_artwork q
        where l.user_id=${job.user_id} and l.id=${job.id} and not (l.content ? 'artwork')
          and (q.user_id,q.lesson_id)=(l.user_id,l.id) and q.attempts=${job.attempts}
        returning l.user_id,l.id
      )
      delete from pilar.archive_artwork q using saved
      where (q.user_id,q.lesson_id)=(saved.user_id,saved.id) returning 1`,
    )
    if (!updated) {
      // A concurrent account removal can finish cleanup before R2 returns.
      const [exists] = await query(
        env,
        (sql) => sql`
        select 1 from pilar.lessons where user_id=${job.user_id} and id=${job.id}`,
      )
      if (!exists) await env.AUDIO.delete(artworkKey(job.user_id, job.id))
    }
  }
  for (let i = 0; i < jobs.length; i += 2) {
    const results = await Promise.allSettled(jobs.slice(i, i + 2).map(processJob))
    if (results.some((result) => result.status === 'rejected'))
      console.warn(JSON.stringify({ event: 'archive_artwork_retry' }))
  }
}

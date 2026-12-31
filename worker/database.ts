import { neon, NeonDbError, type NeonQueryFunction } from '@neondatabase/serverless'
import type { Track, Lesson, Entry, HistoryEntry, Library, Preferences, Topic } from '../src/model.ts'
import type { Memory } from './curriculum.ts'
import { generationLimitMessage } from './budget.ts'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

type SQL = NeonQueryFunction<false, false>
type Query = (sql: SQL) => PromiseLike<Record<string, unknown>[]>
const dailyLimit = () => new ApiError(429, 'Daily limit reached. Try again after 00:00 UTC.')

// Give each statement its own deadline, including writes after a long synthesis.
// Never pass driver details (which can include private data) to callers or logs.
export async function query<T>(env: Env, statement: Query): Promise<T[]> {
  try {
    const sql = neon(env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(15000) } })
    return (await statement(sql)) as T[]
  } catch (error) {
    if (error instanceof NeonDbError) {
      const limit = generationLimitMessage(error.code)
      if (limit) throw new ApiError(429, limit)
      if (error.code === 'PT404') throw new ApiError(404, 'Track unavailable.')
      if (error.code === 'PT429') throw dailyLimit()
      if (error.code === 'PT402')
        throw new ApiError(409, 'Pause a track before scheduling another. You can have two active tracks.')
      if (error.code === 'PT409') {
        const source = 'Source unavailable. Please choose another.'
        if (error.message === 'This track is complete.') throw new ApiError(409, error.message)
        throw new ApiError(
          409,
          error.message === source ? source : 'This lesson has changed. Refresh your library.',
        )
      }
      if (error.code === '23505') throw new ApiError(409, 'This record already exists. Refresh your library.')
      if (error.code === '23503' || error.code === 'P0002')
        throw new ApiError(409, 'This record is unavailable. Refresh your library.')
      if (/^(22|23)/.test(error.code ?? ''))
        throw new ApiError(503, 'This record could not be stored. Please try again.')
    }
  }
  // A transport failure does not tell us whether publication committed.
  throw new Error('database_unavailable')
}

type Claimed = Track & { user_id: string; lease: string }
type UpdatedTrack = { result: { track: Track; discarded: string[] } }
type Row = Omit<
  Lesson,
  'words' | 'title' | 'translation' | 'paragraphs' | 'bridges' | 'questions' | 'shadow' | 'prompt' | 'audio'
> & { content: Lesson }
function unpack({ content, ...meta }: Row): Lesson {
  return { ...content, ...meta }
}

// Nullable profile fields should stay absent on older tracks and saved words.
function unpackTrack<T extends Track>(track: T) {
  if (track.language_variant === null) delete track.language_variant
  return track
}

const trackColumns = (sql: SQL) => sql`
  id,target_lang,language_variant,baseline_cefr,known_langs,path_topic,goal_spec,total_goal_days,
  architectural_order,cron_schedule,source_preferences,topic_tags,paused`

const released = (sql: SQL, user: string) => sql`
  select id,track_id,day,date::text as date,cefr,connector_id,connector_source,source_url,
    source_title,superseded,content
  from pilar.lessons where user_id = ${user} and available_at <= now()`

export async function claim(env: Env) {
  const [track] = await query<Claimed>(
    env,
    (sql) => sql`
    select user_id, leased_until::text as lease, ${trackColumns(sql)} from pilar.claim_next_track()`,
  )
  return track && unpackTrack(track)
}

// Every account query uses the verified identity, including conflict targets on writes.
export class Account {
  constructor(
    private env: Env,
    readonly user: string,
  ) {}

  private async all<T>(statement: (sql: SQL) => ReturnType<SQL>) {
    const records: T[] = []
    for (;;) {
      const next = await query<T>(
        this.env,
        (sql) => sql`${statement(sql)} limit 250 offset ${records.length}`,
      )
      records.push(...next)
      if (next.length < 250) return records
    }
  }

  async state(ifLessons: string | null, ifCovers: string | null = null): Promise<Library | null> {
    if (ifLessons && /^\d{1,8}$/.test(ifLessons)) {
      // Only a reader waiting for a cover needs to inspect lesson content.
      const expected = ifCovers && /^\d{1,8}$/.test(ifCovers) ? Number(ifCovers) : null
      const [row] = await query<{ count: number; covers: number }>(
        this.env,
        (sql) => sql`
        select count(*)::integer as count,
          ${expected === null ? sql`0` : sql`count(content->>'artwork')::integer`} as covers
        from pilar.lessons
        where user_id = ${this.user} and available_at <= now()`,
      )
      if (row.count === Number(ifLessons) && (expected === null || row.covers === expected)) return null
    }
    const [tracks, lessons, history, dictionary] = await Promise.all([
      this.all<Track>(
        (sql) => sql`select ${trackColumns(sql)} from pilar.tracks
        where user_id = ${this.user} order by created_at desc,id`,
      ),
      this.all<Row>((sql) => sql`${released(sql, this.user)} order by available_at desc,superseded,id`),
      this.all<HistoryEntry>(
        (sql) => sql`
        select lesson_id,comprehension_score,answers,missed_grammar,writing,shadowed,review,
          to_char(completed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as completed_at
        from pilar.lesson_history where user_id = ${this.user} order by lesson_history.completed_at desc,lesson_id`,
      ),
      this.all<Entry>(
        (sql) => sql`
        select id,lesson_id,connector_source,word_surface,reading,lemma,literal_translation,contextual_translation,
          morphology_note,source_sentence,cloze_sentence,mastery_status
        from pilar.user_dictionary where user_id = ${this.user} order by created_at desc,id`,
      ),
    ])
    for (const entry of dictionary) if (entry.reading === null) delete entry.reading
    for (const entry of history) if (entry.review === null) delete entry.review
    return { tracks: tracks.map(unpackTrack), lessons: lessons.map(unpack), history, dictionary }
  }

  async lesson(id: string) {
    const [row] = await query<Row>(this.env, (sql) => sql`${released(sql, this.user)} and id = ${id}`)
    if (!row) throw new ApiError(404, 'Lesson unavailable.')
    return unpack(row)
  }

  async track(id: string) {
    const [track] = await query<Track>(
      this.env,
      (sql) => sql`
      select ${trackColumns(sql)} from pilar.tracks
      where user_id = ${this.user} and id = ${id}`,
    )
    if (!track) throw new ApiError(404, 'Track unavailable.')
    return unpackTrack(track)
  }

  async reserveTranslation() {
    const [reservation] = await query(
      this.env,
      (sql) => sql`
      insert into pilar.translation_usage as usage (user_id, utc_day, attempts)
      values (${this.user}, (now() at time zone 'UTC')::date, 1)
      on conflict (user_id) do update set utc_day = excluded.utc_day,
        attempts = case when usage.utc_day = excluded.utc_day then usage.attempts + 1 else 1 end
      where usage.utc_day < excluded.utc_day or (usage.utc_day = excluded.utc_day and usage.attempts < 20)
      returning attempts`,
    )
    if (!reservation) throw new ApiError(429, 'Daily translation limit reached. Try again after 00:00 UTC.')
  }

  async addTranslation(
    id: string,
    result: Pick<Lesson, 'word_translations' | 'sentence_translations' | 'title_translations'>,
  ) {
    // Merge in the database so two tabs adding different languages cannot
    // overwrite each other's translations or a concurrent audio update.
    const [row] = await query(
      this.env,
      (sql) => sql`
      update pilar.lessons set content = content || jsonb_build_object(
        'word_translations', coalesce(content->'word_translations', '{}'::jsonb) || ${JSON.stringify(result.word_translations)}::jsonb,
        'sentence_translations', coalesce(content->'sentence_translations', '{}'::jsonb) || ${JSON.stringify(result.sentence_translations)}::jsonb,
        'title_translations', coalesce(content->'title_translations', '{}'::jsonb) || ${JSON.stringify(result.title_translations ?? {})}::jsonb
      ) where user_id = ${this.user} and id = ${id} and available_at <= now() returning id`,
    )
    if (!row) throw new ApiError(404, 'Lesson unavailable.')
  }

  async forSwap(id: string) {
    const replace = await this.lesson(id)
    if (replace.superseded) throw new ApiError(409, 'This lesson has changed. Refresh your library.')
    const track = await this.track(replace.track_id)
    const memory = await this.lookback(track.id)
    if (memory.recent[0]?.day !== replace.day)
      throw new ApiError(409, 'Only the latest daily lesson can be swapped.')
    return { replace, track, memory }
  }

  async manualUsage() {
    const [usage] = await query<{ attempts: number }>(
      this.env,
      (sql) => sql`select attempts from pilar.generation_usage
        where user_id = ${this.user} and utc_day = (now() at time zone 'UTC')::date`,
    )
    return usage?.attempts ?? 0
  }

  async reserveGeneration(
    scheduled: boolean,
    membership?: (env: Env, user: string) => Promise<{ status: string; periodEnd: string | null }>,
  ) {
    const reserve = async (paidUntil: string | null) => {
      const [row] = await query<{ reserved: boolean }>(
        this.env,
        (sql) =>
          sql`select pilar.try_reserve_generation(${this.user}, ${scheduled}, ${paidUntil}) as reserved`,
      )
      return row.reserved
    }
    if (await reserve(null)) return
    // Only an extra attempt needs a fresh check for this verified identity.
    const plan = await membership?.(this.env, this.user)
    if (plan?.status !== 'active' || !plan.periodEnd || !(await reserve(plan.periodEnd))) throw dailyLimit()
  }

  async delivery(trackId: string, paused: boolean) {
    const [row] = await query<UpdatedTrack>(
      this.env,
      (sql) => sql`select pilar.set_delivery(${this.user}, ${trackId}, ${paused}) as result`,
    )
    return { ...row.result, track: unpackTrack(row.result.track) }
  }

  async preferences(trackId: string, preferences: Preferences, tags: Topic[]) {
    const [row] = await query<UpdatedTrack>(
      this.env,
      (sql) => sql`
      select pilar.set_source_preferences(
        ${this.user}, ${trackId}, ${JSON.stringify(preferences)}::jsonb, ${tags}::text[]
      ) as result`,
    )
    return { ...row.result, track: unpackTrack(row.result.track) }
  }

  async lookback(trackId: string): Promise<Memory> {
    const scope = (sql: SQL) => sql`where user_id = ${this.user} and track_id = ${trackId}`
    const [history, saved, recent] = await Promise.all([
      query<Memory['history'][number]>(
        this.env,
        // The last quiz item tests grammar. A concept label can be as vague as
        // "grammar", so recover that item's question and explanation if missed.
        // PostgreSQL arrays start at 1, while the JSON questions start at 0.
        (sql) => sql`
        select h.comprehension_score, h.missed_grammar,
          case when h.answers[3] <> (l.content #>> '{questions,2,answer}')::integer then
            concat_ws(' ', l.content #>> '{questions,2,question}', l.content #>> '{questions,2,explanation}')
          end as grammar_review
        from pilar.lesson_history h join pilar.lessons l
          on l.user_id = h.user_id and l.track_id = h.track_id and l.id = h.lesson_id
        where h.user_id = ${this.user} and h.track_id = ${trackId}
        order by h.completed_at desc limit 14`,
      ),
      query<Memory['saved'][number]>(
        this.env,
        (sql) => sql`
        select word_surface,mastery_status from pilar.user_dictionary
        ${scope(sql)} and mastery_status <> 'mastered' order by created_at desc limit 50`,
      ),
      query<Memory['recent'][number]>(
        this.env,
        (sql) => sql`
        select day,source_url,connector_id from pilar.lessons
        ${scope(sql)} and available_at <= now() order by day desc,superseded,available_at desc,id limit 30`,
      ),
    ])
    return { history, saved, recent }
  }

  private async publishDate(edition: Lesson, statement: (sql: SQL, content: string) => ReturnType<SQL>) {
    const [row] = await query<{ date: string }>(this.env, (sql) => {
      const publish = statement(sql, JSON.stringify({ ...edition, artwork: edition.artwork ?? undefined }))
      if (edition.artwork) return publish
      // Queue only this newly published lesson, in the same transaction. The
      // materialized result runs the publisher once, before the foreign key check.
      // Retrying from the passage needs no image URL or additional learner slot.
      return sql`
        with published as materialized (${publish}), queued as (
          insert into pilar.archive_artwork(user_id,lesson_id)
          select ${this.user},${edition.id}::uuid from published
        )
        select date from published`
    })
    return row.date
  }

  async publishExtra(edition: Lesson, dailyId: string) {
    const date = await this.publishDate(
      edition,
      (sql, content) =>
        sql`select pilar.publish_extra(${this.user}, ${content}::jsonb, ${dailyId}::uuid)::text as date`,
    )
    return { ...edition, extra: true, superseded: true, date }
  }

  async publish(edition: Lesson, foundation?: Track, replacingId?: string, lease?: string) {
    const date = await this.publishDate(edition, (sql, content) =>
      lease
        ? sql`select pilar.publish_claimed_drum(
            ${this.user}, ${content}::jsonb, ${lease}::timestamptz
          )::text as date`
        : sql`select pilar.publish_drum(
            ${this.user}, ${content}::jsonb,
            ${foundation ? JSON.stringify(foundation) : null}::jsonb, ${replacingId ?? null}::uuid
          )::text as date`,
    )
    return { ...edition, date }
  }

  async saveWord(lesson: Lesson, entry: Entry) {
    await query(
      this.env,
      (sql) => sql`
      insert into pilar.user_dictionary(
        user_id,id,lesson_id,track_id,connector_source,word_surface,reading,lemma,literal_translation,
        contextual_translation,morphology_note,source_sentence,cloze_sentence,mastery_status
      ) values (
        ${this.user},${entry.id},${lesson.id},${lesson.track_id},${lesson.connector_source},
        ${entry.word_surface},${entry.reading ?? null},${entry.lemma},${entry.literal_translation},${entry.contextual_translation},
        ${entry.morphology_note},${entry.source_sentence},${entry.cloze_sentence},${entry.mastery_status}
      )
      on conflict (user_id,id) do update set
        lesson_id = excluded.lesson_id, track_id = excluded.track_id, connector_source = excluded.connector_source,
        word_surface = excluded.word_surface, reading = excluded.reading, lemma = excluded.lemma,
        literal_translation = excluded.literal_translation,
        contextual_translation = excluded.contextual_translation, morphology_note = excluded.morphology_note,
        source_sentence = excluded.source_sentence, cloze_sentence = excluded.cloze_sentence,
        mastery_status = excluded.mastery_status`,
    )
  }

  async reserveReview(trackId: string) {
    // The upsert serializes simultaneous attempts, including retakes from different tabs.
    const [profile] = await query<Pick<Track, 'target_lang' | 'known_langs' | 'language_variant'>>(
      this.env,
      (sql) => sql`
        with reservation as (
          insert into pilar.practice_usage as usage (user_id, utc_day, attempts)
          values (${this.user}, (now() at time zone 'UTC')::date, 1)
          on conflict (user_id) do update set utc_day = excluded.utc_day,
            attempts = case when usage.utc_day = excluded.utc_day then usage.attempts + 1 else 1 end
          where usage.utc_day < excluded.utc_day
            or (usage.utc_day = excluded.utc_day and usage.attempts < 20)
          returning user_id
        )
        select target_lang, known_langs, language_variant from pilar.tracks join reservation using (user_id)
        where user_id = ${this.user} and id = ${trackId}`,
    )
    return profile
  }

  async saveResult(lesson: Lesson, entry: HistoryEntry) {
    await query(
      this.env,
      (sql) => sql`
      insert into pilar.lesson_history(
        user_id,lesson_id,track_id,date,cefr,connector_source,comprehension_score,
        answers,missed_grammar,writing,shadowed,completed_at,review
      ) values (
        ${this.user},${lesson.id},${lesson.track_id},${lesson.date},${lesson.cefr},${lesson.connector_source},
        ${entry.comprehension_score},${entry.answers},${entry.missed_grammar},${entry.writing},
        ${entry.shadowed},${entry.completed_at},${entry.review ? JSON.stringify(entry.review) : null}::jsonb
      )
      on conflict (user_id,lesson_id) do update set
        comprehension_score = excluded.comprehension_score, answers = excluded.answers,
        missed_grammar = excluded.missed_grammar, writing = excluded.writing,
        shadowed = excluded.shadowed, completed_at = excluded.completed_at, review = excluded.review`,
    )
  }

  async removeWord(id: string) {
    await query(
      this.env,
      (sql) => sql`
      delete from pilar.user_dictionary where user_id = ${this.user} and id = ${id}`,
    )
  }
}

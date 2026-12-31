import { useEffect, useRef, useState } from 'react'
import { accessToken, type Session } from './auth'
import { publicUrl } from './article-url'
import {
  connectors,
  topicGroups,
  topics,
  type Track,
  type Lesson,
  type HistoryEntry,
  type Library,
  type Entry,
  type Word,
  type SourceOptions,
} from './model'
import { orderedConnectors } from './selection'
import { lessons } from './content'
import { refreshStarterAudio, starter } from './starter'
import { readSetting, saveSetting } from './storage'
import { languages, sampleLanguages, variantFor } from './languages'

export { languages, sampleLanguages, topics }
export function localGeneration() {
  return location.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
}
export function sampleTrackId(code: string) {
  return code === 'ru' ? 'demo' : 'sample-' + code
}
export const defaults: Track = {
  id: 'demo',
  target_lang: 'ru',
  baseline_cefr: 'A2',
  known_langs: ['en'],
  path_topic: topics[0],
  goal_spec: 'Read history articles in Russian without a translation',
  total_goal_days: 60,
  architectural_order: 'doric',
  cron_schedule: {
    time: '21:00',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',
    minutes: 12,
  },
}
const storageKey = 'pilar.v1'
const bundled = new Set(lessons.map((l) => l.id))
export function countLabel(count: number, noun: 'day' | 'minute' | 'lesson' | 'word' | 'saved word') {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function dateLabel(day: string) {
  return new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
function makeSample(): Library {
  const archive = lessons.map((l) => {
    const d = new Date()
    d.setDate(d.getDate() + l.day - 14)
    return { ...l, date: d.toLocaleDateString('sv-SE') }
  })
  const history = archive.slice(0, -1).map((l) => ({
    lesson_id: l.id,
    answers: l.questions.map((q) => q.answer),
    comprehension_score: 3,
    missed_grammar: [],
    shadowed: true,
    writing: '',
    completed_at: l.date + 'T21:00:00.000Z',
  }))
  const dictionary: Entry[] = []
  for (const lemma of [
    'холм',
    'древний',
    'колонна',
    'храм',
    'мрамор',
    'богиня',
    'статуя',
    'город',
    'золото',
  ]) {
    const lesson = archive
      .slice(0, -1)
      .reverse()
      .find((l) => l.words.some((w) => w.lemma === lemma))
    const word = lesson?.words.find((w) => w.lemma === lemma)
    if (word && lesson)
      dictionary.push({
        ...word,
        lesson_id: lesson.id,
        id: crypto.randomUUID(),
        connector_source: lesson.connector_source,
        mastery_status: dictionary.length < 4 ? 'learning' : 'mastered',
      })
  }
  return { tracks: [defaults], lessons: archive, history, dictionary }
}
function getLocal(): Library {
  const stored = readSetting(storageKey)
  if (stored) {
    try {
      const saved = JSON.parse(stored)
      return {
        ...saved,
        lessons: [
          ...saved.lessons.map(refreshStarterAudio),
          ...lessons.map((l) => ({
            ...l,
            date: saved.dates[l.day],
            superseded: saved.archived?.includes(l.id),
          })),
        ],
      }
    } catch {
      /* Invalid data falls back to the bundled readings. */
    }
  }
  return makeSample()
}
function withSample(library: Library, sample: string): Library {
  const id = sampleTrackId(sample)
  if (!sampleLanguages.includes(sample) || library.tracks.some((t) => t.id === id)) return library
  const track: Track = {
    ...defaults,
    id,
    target_lang: sample,
    baseline_cefr: 'A1',
    total_goal_days: 1,
    goal_spec: 'Read about the Parthenon in ' + languages[sample],
    cron_schedule: { ...defaults.cron_schedule, minutes: 3 },
  }
  return { ...library, tracks: [...library.tracks, track], lessons: [...library.lessons, starter(track)] }
}
export function localRequest(path: string, body: unknown, signal?: AbortSignal) {
  if (!localGeneration()) throw new Error('Sign in to create a personalized lesson.')
  return fetch('/__pilar/' + path, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Pilar-Local': '1' },
    body: JSON.stringify(body),
  })
}
export type Override = Omit<SourceOptions, 'replace'>
export type Settings = Required<Pick<Track, 'source_preferences' | 'topic_tags'>>
async function localLesson(
  data: Library,
  track: Track,
  choice: Override,
  current?: Lesson,
  signal?: AbortSignal,
): Promise<Lesson> {
  if (choice.custom?.url) publicUrl(choice.custom.url.trim())
  const recent = data.lessons
    .filter((l) => l.track_id === track.id)
    .sort((a, b) => b.day - a.day || Number(!!a.superseded) - Number(!!b.superseded))
  const ids = new Set(recent.map((l) => l.id))
  const date = current?.date || new Date().toLocaleDateString('sv-SE')
  // The bundled lessons only cover each sample's default variety.
  const simple =
    track.known_langs.join() === 'en' &&
    !choice.custom &&
    (!track.language_variant || track.language_variant === variantFor(track.target_lang)?.id)
  if (
    simple &&
    !current &&
    !choice.connector_id &&
    !track.topic_tags?.length &&
    !Object.keys(track.source_preferences || {}).length &&
    track.path_topic === topics[0]
  ) {
    if (track.target_lang !== 'ru') return starter(track)
    return { ...lessons[0], track_id: track.id, id: crypto.randomUUID(), date }
  }
  if (simple && track.target_lang === 'ru' && track.baseline_cefr === 'A2') {
    const { sourceSamples } = await import('./content/sourceSamples')
    // Match the same section the publisher would serve. A deliberate choice
    // outside the current filters can still override them for one reading.
    const forced = connectors.find((c) => c.id === choice.connector_id)
    const tags = track.topic_tags || []
    const override = forced && !forced.tags.some((tag) => tags.includes(tag))
    const bank = [...sourceSamples, ...lessons].filter(
      (l) =>
        override ||
        !tags.length ||
        !l.source_topic ||
        tags.includes(l.source_topic) ||
        (tags.includes('Sports') && topicGroups['Sport & racing'].some((t) => t === l.source_topic)),
    )
    const offered = orderedConnectors(track, { ...choice, replace: current })
    const selected = offered
      .map((id) =>
        bank.find((l) => l.connector_id === id && !recent.some((prev) => prev.source_url === l.source_url)),
      )
      .find(Boolean)
    if (selected)
      return { ...selected, track_id: track.id, id: crypto.randomUUID(), day: current?.day || 1, date }
  }
  const memory = {
    recent: recent
      .slice(0, 50)
      .map(({ day, connector_id, source_url }) => ({ day, connector_id, source_url })),
    saved: data.dictionary
      .filter((e) => ids.has(e.lesson_id))
      .slice(0, 100)
      .map(({ word_surface, mastery_status }) => ({ word_surface, mastery_status })),
    history: data.history
      .filter((h) => ids.has(h.lesson_id))
      .slice(0, 10)
      .map(({ comprehension_score, missed_grammar }) => ({ comprehension_score, missed_grammar })),
  }
  const replace = current && {
    day: current.day,
    connector_id: current.connector_id,
    connector_source: current.connector_source,
    source_url: current.source_url,
  }
  const res = await localRequest('lesson', { track, memory, options: { ...choice, replace } }, signal)
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.lesson)
    throw new Error(body?.error || 'New articles require a connected account or the local Pilar server.')
  return { ...body.lesson, date }
}
export async function api(user: string, path: string, body?: unknown, remove = false) {
  // A queued write can outlive the workspace that created it.
  const token = await accessToken(user)
  const r = await fetch('/api/' + path, {
    method: remove ? 'DELETE' : body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok)
    throw new Error(
      (await r.json().catch(() => null))?.error || 'Pilar could not save your changes. Please try again.',
    )
  return r.status === 204 ? null : r.json()
}
const empty: Library = { tracks: [], lessons: [], dictionary: [], history: [] }
export function useLibrary(session: Session | null, sample: string) {
  const writes = useRef(Promise.resolve())
  const confirmed = useRef(new Map<string, Settings>())
  const revision = useRef(new Map<string, number>())
  const [data, setData] = useState<Library>(() => (session ? empty : withSample(getLocal(), sample)))
  const [issue, setIssue] = useState('')
  const [opening, setOpening] = useState<'loading' | 'ready' | 'failed'>(session ? 'loading' : 'ready')
  const user = session?.user.id
  useEffect(() => {
    if (!user) return
    let mounted = true
    let condition = ''
    const refresh = (full = false) => {
      api(user, full ? 'state' : 'state' + condition)
        .then((lib: Library | null) => {
          if (mounted && lib) {
            const covers = lib.lessons.filter((lesson) => lesson.artwork).length
            condition = '?ifLessons=' + lib.lessons.length
            if (covers < lib.lessons.length) condition += '&ifCovers=' + covers
            setData(lib)
            setOpening('ready')
          }
        })
        .catch((e) => {
          if (!mounted) return
          if (!condition) setOpening('failed')
          else setIssue(e.message)
        })
    }
    refresh()
    // A background tab should not keep the Neon compute awake all day.
    const refreshVisible = (event?: Event) => {
      if (!document.hidden) refresh(!!event)
    }
    document.addEventListener('visibilitychange', refreshVisible)
    const id = setInterval(refreshVisible, 60000)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', refreshVisible)
      clearInterval(id)
    }
  }, [user])
  useEffect(() => {
    if (user || !data.tracks.length) return
    const original = data.lessons.filter((l) => bundled.has(l.id))
    const dates = Object.fromEntries(original.map((l) => [l.day, l.date]))
    const archived = original.filter((l) => l.superseded).map((l) => l.id)
    const saved = saveSetting(
      storageKey,
      JSON.stringify({ ...data, dates, archived, lessons: data.lessons.filter((l) => !bundled.has(l.id)) }),
    )
    if (!saved) setIssue('Browser storage is unavailable. Changes will only last until you reload.')
  }, [user, data])
  function openSample(code: string) {
    if (!user) setData((library) => withSample(library, code))
  }
  async function delivery(trackId: string, paused: boolean) {
    if (!user) throw new Error('Please sign in to change delivery.')
    const { track } = await api(user, 'delivery', { track_id: trackId, paused })
    setData((d) => ({
      ...d,
      tracks: d.tracks.map((t) => (t.id === trackId ? { ...t, paused: track.paused } : t)),
    }))
  }
  async function addTrack(track: Track, choice: Override = {}) {
    const lesson: Lesson = user
      ? (await api(user, 'tracks', { track, ...choice })).lesson
      : await localLesson(data, track, choice)
    setData((d) => ({ ...d, tracks: [track, ...d.tracks], lessons: [lesson, ...d.lessons] }))
    return lesson
  }
  function preferences(track: Track, settings: Settings) {
    const id = track.id
    const apply = (values: Settings) =>
      setData((d) => ({ ...d, tracks: d.tracks.map((t) => (t.id === id ? { ...t, ...values } : t)) }))
    apply(settings)
    if (!user) return
    const version = (revision.current.get(id) || 0) + 1
    revision.current.set(id, version)
    if (!confirmed.current.has(id))
      confirmed.current.set(id, {
        source_preferences: track.source_preferences || {},
        topic_tags: track.topic_tags || [],
      })
    // Keep rapid hide / undo writes in order. Roll back only the newest failed intent.
    writes.current = writes.current.then(async () => {
      try {
        await api(user, 'preferences', { track_id: id, ...settings })
        confirmed.current.set(id, settings)
      } catch (error) {
        if (revision.current.get(id) === version) {
          apply(confirmed.current.get(id)!)
          setIssue((error as Error).message)
        }
      }
    })
  }
  async function requestLesson(
    track: Track,
    current: Lesson,
    choice: Override,
    mode: 'swap' | 'extra',
    signal: AbortSignal,
  ) {
    await writes.current
    const result: Lesson = user
      ? (await api(user, mode, { lesson_id: current.id, ...choice })).lesson
      : await localLesson(
          data,
          track,
          choice,
          mode === 'extra' ? { ...current, date: new Date().toLocaleDateString('sv-SE') } : current,
          signal,
        )
    if (signal.aborted && !user) return
    const lesson = mode === 'extra' ? { ...result, extra: true, superseded: true } : result
    setData((d) => ({
      ...d,
      lessons: [
        lesson,
        ...d.lessons
          .filter((l) => l.id !== lesson.id)
          .map((l) => (mode === 'swap' && l.id === current.id ? { ...l, superseded: true } : l)),
      ],
    }))
    return lesson
  }
  async function addTranslation(lessonId: string, language: string) {
    if (!user) throw new Error('Sign in to request a new translation.')
    const result = await api(user, 'translation', { lesson_id: lessonId, language })
    setData((d) => ({
      ...d,
      lessons: d.lessons.map((l) =>
        l.id !== lessonId
          ? l
          : {
              ...l,
              word_translations: { ...l.word_translations, ...result.word_translations },
              sentence_translations: { ...l.sentence_translations, ...result.sentence_translations },
              title_translations: { ...l.title_translations, ...result.title_translations },
            },
      ),
    }))
  }
  async function saveWord(word: Word, lesson: Lesson, existing?: Entry, remove = false) {
    const entry: Entry = existing || {
      ...word,
      lesson_id: lesson.id,
      id: crypto.randomUUID(),
      connector_source: lesson.connector_source,
      mastery_status: 'new',
    }
    if (user)
      await (remove
        ? api(user, 'dictionary/' + entry.id, undefined, true)
        : api(user, 'dictionary', { entry }))
    setData((d) => {
      const rest = d.dictionary.filter((e) => e.id !== entry.id)
      return { ...d, dictionary: remove ? rest : [entry, ...rest] }
    })
  }
  async function saveProgress(entry: HistoryEntry, review = false) {
    let result = entry
    if (user) {
      result = (await api(user, 'history', { entry, review })).entry
    } else if (review && localGeneration()) {
      const lesson = data.lessons.find((l) => l.id === entry.lesson_id)
      const track = data.tracks.find((t) => t.id === lesson?.track_id)
      if (lesson && track) {
        const { cefr, paragraphs, questions, bridges, prompt } = lesson
        const { target_lang, known_langs, language_variant } = track
        const response = await localRequest(
          'review',
          {
            lesson: { cefr, paragraphs, questions, bridges, prompt },
            track: { target_lang, known_langs, language_variant },
            entry: {
              answers: entry.answers,
              writing: entry.writing,
              comprehension_score: entry.comprehension_score,
            },
          },
          AbortSignal.timeout(125000),
        ).catch(() => null)
        const body = response?.ok ? await response.json().catch(() => null) : null
        result = { ...entry, review: body?.review ?? { issue: 'unavailable' } }
      }
    }
    setData((d) => ({ ...d, history: [result, ...d.history.filter((h) => h.lesson_id !== entry.lesson_id)] }))
  }
  return {
    user,
    opening,
    data,
    addTrack,
    openSample,
    delivery,
    preferences,
    requestLesson,
    addTranslation: user ? addTranslation : undefined,
    saveWord,
    saveProgress,
    issue,
    setIssue,
  }
}
export type SaveWord = ReturnType<typeof useLibrary>['saveWord']

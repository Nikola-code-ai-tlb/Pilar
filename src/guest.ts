import { languages, sampleLanguages } from './languages'
import { topics, type Entry, type Lesson, type Library, type Track, type Word } from './model'
import { starter } from './starter'
import { readSetting, saveSetting } from './storage'

export const guestKey = 'pilar.v1'

// The home page can save a sample before the reader has loaded the bundled course.
// Course dates and archived IDs are added when the reader first opens.
type Guest = Library & { dates?: Record<number, string>; archived?: string[] }

export function readGuest(): Guest {
  const stored = readSetting(guestKey)
  if (stored) {
    try {
      const data = JSON.parse(stored)
      if ([data.tracks, data.lessons, data.history, data.dictionary].every(Array.isArray)) return data
    } catch {
      /* Invalid data falls back to an empty guest library. */
    }
  }
  return { tracks: [], lessons: [], history: [], dictionary: [] }
}

export function writeGuest(data: Guest) {
  return saveSetting(guestKey, JSON.stringify(data))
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

export function withSample(library: Library, sample: string): Library {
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

export function newEntry(word: Word, lesson: Lesson): Entry {
  return {
    ...word,
    lesson_id: lesson.id,
    id: crypto.randomUUID(),
    connector_source: lesson.connector_source,
    mastery_status: 'new',
  }
}

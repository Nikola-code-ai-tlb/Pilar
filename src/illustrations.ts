import { topics, type Lesson, type Topic, type Track } from './model'

// Keep the displayed label and its illustration tied to the same category.
const artwork = {
  'History & Archaeology': 'history',
  'Science & Nature': 'science',
  'World News': 'news',
  Literature: 'literature',
  Technology: 'technology',
  'Everyday Culture': 'culture',
  Geography: 'geography',
  'Custom reading': 'custom',
} as const satisfies Record<Topic | 'Custom reading', string>

export function lessonHero(
  lesson: Pick<Lesson, 'source_topic' | 'connector_id'>,
  track: Pick<Track, 'path_topic'>,
) {
  const category =
    topics.find((topic) => topic === lesson.source_topic) ??
    (lesson.connector_id === 'custom'
      ? 'Custom reading'
      : topics.find((topic) => topic === track.path_topic)) ??
    'Custom reading'
  const name = artwork[category]
  return { category, name, src: '/heroes/' + name + '.webp' }
}

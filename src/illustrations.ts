import { topics, type Lesson, type Topic, type Track } from './model.ts'

// Local fallbacks also cover older editions, offline readers and provider outages.
const artwork = {
  'History & Archaeology': 'history',
  'Science & Nature': 'science',
  'World News': 'news',
  Literature: 'literature',
  Technology: 'technology',
  'Everyday Culture': 'culture',
  Geography: 'geography',
  Sports: 'sports',
  Football: 'football',
  Basketball: 'basketball',
  Tennis: 'tennis',
  'Formula 1': 'racing',
  Business: 'business',
  Politics: 'politics',
  Europe: 'europe',
  'US News': 'us-news',
  Climate: 'climate',
  Health: 'health',
  Space: 'space',
  'Custom reading': 'custom',
} as const satisfies Record<Topic | 'Custom reading', string>

// The source stays stable when samples are opened on a new track or swapped.
const subjects = new Map([
  ['Ancient City of Nessebar', 'nessebar'],
  ['Archaeological Areas of Pompei, Herculaneum and Torre Annunziata', 'pompeii'],
  ['Göreme National Park and the Rock Sites of Cappadocia', 'cappadocia'],
  ['Venice and its Lagoon', 'venice'],
  ['Building Stonehenge', 'stonehenge'],
  ['Petra', 'petra'],
  ['The World Saves Abu Simbel', 'abu-simbel'],
  ['Ryoan-ji Temple', 'ryoan-ji'],
  ['Historic Sanctuary of Machu Picchu', 'machu-picchu'],
  ['Ancient Greek Theatres', 'theatre'],
  ['The Erechtheion', 'erechtheion'],
  ['Parthenon. West pediment. Athena', 'gods'],
  ['Relief of the “Pensive Athena”', 'athena'],
  ['The Parthenon Gallery', 'history'],
  ['Earth’s oldest crystals are rewriting our planet’s origin story', 'crystals'],
  ["'Deepfake' among 100 new AI terms developed for BSL users", 'gestures'],
  ['Alice’s Adventures in Wonderland', 'rabbit'],
  ['World Cup final: Argentina beat France on penalties in dramatic Qatar showpiece', 'football'],
])

export function lessonHero(
  lesson: Partial<Pick<Lesson, 'source_topic' | 'connector_id' | 'source_title'>>,
  track: Pick<Track, 'path_topic'>,
) {
  const category: Topic | 'Custom reading' =
    topics.find((topic) => topic === lesson.source_topic) ??
    (lesson.connector_id === 'custom'
      ? 'Custom reading'
      : topics.find((topic) => topic === track.path_topic)) ??
    'Custom reading'
  const name = subjects.get(lesson.source_title ?? '') ?? artwork[category]
  return { category, name, src: '/heroes/' + name + '.webp' }
}

import type { Lesson } from '../model'
import { activities } from './activities'
import { annotate } from './lexicon'
import { readings } from './readings'
import { acropolisComparisons } from './comparisons'
import recordings from './recordings.json' with { type: 'json' }

/** Static offline course. The demo library shifts these dates to end today. */
export const lessons: Lesson[] = readings.map((reading, i) => {
  const day = i + 1
  const words = reading.paragraphs.flatMap((p) => annotate(p.text))
  return {
    id: 'demo-' + day,
    track_id: 'demo',
    day,
    date: new Date(Date.UTC(2026, 11, day + 2)).toISOString().slice(0, 10),
    cefr: 'A2',
    source_topic: 'History & Archaeology',
    ...reading,
    connector_id:
      reading.connector_source === 'UNESCO'
        ? 'unesco'
        : reading.connector_source === 'Acropolis Museum'
          ? 'acropolis'
          : undefined,
    ...activities[i],
    words,
    ...(day === 14 && acropolisComparisons(words)),
    ...(day === 14 && { title_translations: { es: 'La Acrópolis de Atenas', sr: 'Атински Акропољ' } }),
    audio: recordings[i],
  }
})

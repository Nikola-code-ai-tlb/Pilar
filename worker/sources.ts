import type { ConnectorId, SourceArticle, SourceOptions, Track } from '../src/model.ts'
import { orderedConnectors } from '../src/selection.ts'
import {
  adaptExcerpt,
  type ContentConnector,
  CustomUrlConnector,
  EditorialFeedConnector,
  LiteratureConnector,
} from './connectors/adapters.ts'
import { articleKey, SourceError, type Transport } from './connectors/network.ts'

export { orderedConnectors }
export { SourceError, type Transport } from './connectors/network.ts'

const adapters: Record<ConnectorId, ContentConnector> = {
  acropolis: new EditorialFeedConnector('acropolis'),
  smithsonian: new EditorialFeedConnector('smithsonian'),
  sciencedaily: new EditorialFeedConnector('sciencedaily'),
  bbc: new EditorialFeedConnector('bbc'),
  bbc_sport: new EditorialFeedConnector('bbc_sport'),
  espn: new EditorialFeedConnector('espn'),
  sky: new EditorialFeedConnector('sky'),
  nasa: new EditorialFeedConnector('nasa'),
  cnbc: new EditorialFeedConnector('cnbc'),
  aljazeera: new EditorialFeedConnector('aljazeera'),
  unesco: new EditorialFeedConnector('unesco'),
  guardian: new EditorialFeedConnector('guardian'),
  gutenberg: new LiteratureConnector(),
  custom: new CustomUrlConnector(),
}

export async function selectArticle(
  track: Track,
  previous: string[],
  lessonWords: number,
  options: SourceOptions = {},
  transport?: Transport,
): Promise<SourceArticle> {
  if (options.custom && options.connector_id && options.connector_id !== 'custom')
    throw new SourceError(400, 'Choose a built-in connector or paste an article.')
  const candidates = orderedConnectors(track, options)
  if (!candidates.length)
    throw new SourceError(
      409,
      options.custom || options.connector_id
        ? 'This source is hidden or unavailable. Enable it on the source shelf first.'
        : 'No active sources match this track. Enable a source or broaden your topic filters.',
    )
  const context = { track, previous: previous.filter(Boolean).map(articleKey), options, transport }
  let failure = new SourceError(
    502,
    'Unable to read these sources. Try another link or paste the article text.',
  )
  for (const id of candidates) {
    try {
      // A short lesson can lose the distinction between a subject and its
      // predecessor if we truncate the evidence to the learner's word count.
      // Give editorial follow-ups more context for matching review vocabulary.
      const editorialReview = previous.length > 0 && id !== 'custom' && id !== 'gutenberg'
      // A beginner plan can be just 26 words. Give the reviewer enough
      // source material for two paragraphs and three independent questions.
      // Preserve the requested excerpt size for private pasted material.
      const sourceWords = editorialReview
        ? Math.min(500, lessonWords + 300)
        : options.custom?.text
          ? lessonWords
          : Math.max(110, lessonWords)
      return adaptExcerpt(await adapters[id].fetch(context), sourceWords)
    } catch (error) {
      if (error instanceof SourceError) failure = error
    }
  }
  throw failure
}

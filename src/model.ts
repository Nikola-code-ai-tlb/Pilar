export const levels = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type Level = (typeof levels)[number]
export type Order = 'doric' | 'ionic' | 'corinthian'
export const topics = [
  'History & Archaeology',
  'Science & Nature',
  'World News',
  'Literature',
  'Technology',
  'Everyday Culture',
  'Geography',
] as const
export type Topic = (typeof topics)[number]
export const connectors = [
  { id: 'acropolis', title: 'Acropolis Museum', tags: ['History & Archaeology', 'Everyday Culture'] },
  {
    id: 'smithsonian',
    title: 'Smithsonian Magazine',
    tags: ['History & Archaeology', 'Everyday Culture', 'Science & Nature'],
  },
  {
    id: 'sciencedaily',
    title: 'ScienceDaily',
    tags: ['Science & Nature', 'History & Archaeology', 'Technology'],
  },
  {
    id: 'bbc',
    title: 'BBC News',
    tags: ['World News', 'Science & Nature', 'Everyday Culture', 'Technology'],
  },
  { id: 'unesco', title: 'UNESCO', tags: ['Geography', 'History & Archaeology', 'Everyday Culture'] },
  { id: 'gutenberg', title: 'Project Gutenberg', tags: ['Literature'] },
  { id: 'guardian', title: 'The Guardian', tags: ['World News', 'Literature', 'Technology', 'Geography'] },
  { id: 'custom', title: 'Custom source', tags: [] },
] as const
export type ConnectorId = (typeof connectors)[number]['id']
export type SourceState = 'active' | 'prioritized' | 'hidden'
export type Preferences = Partial<Record<ConnectorId, SourceState>>
export type SourceOptions = {
  connector_id?: ConnectorId
  custom?: { url?: string; text?: string }
  replace?: Lesson
}
export type SourceArticle = {
  topic?: Topic
  title: string
  sourceName: string
  sourceUrl: string
  rawText: string
  publishedAt: string | null
  connector_id: ConnectorId
}
export const orderFor = (level: Level): Order =>
  level.startsWith('A') ? 'doric' : level.startsWith('B') ? 'ionic' : 'corinthian'
export interface Track {
  paused?: boolean
  source_preferences?: Preferences
  topic_tags?: Topic[]
  id: string
  target_lang: string
  language_variant?: string
  baseline_cefr: Level
  known_langs: string[]
  path_topic: string
  goal_spec: string
  total_goal_days: number
  architectural_order: Order
  cron_schedule: { time: string; timezone: string; minutes: number }
}
export interface Word {
  word_surface: string
  reading?: string
  lemma: string
  literal_translation: string
  contextual_translation: string
  morphology_note: string
  source_sentence: string
  cloze_sentence: string
}
export type Speed = 'slow' | 'native'
export interface AudioTrack {
  url: string
  provider?: 'elevenlabs'
  // Duration and word starts always use the recording's original timeline.
  playbackRate?: number
  duration: number
  starts: number[]
}
export interface Lesson {
  source_topic?: Topic
  connector_id?: ConnectorId
  superseded?: boolean
  published_at?: string | null
  sentence_translations?: Record<string, Record<string, string>>
  word_translations?: Record<string, string[]>
  id: string
  track_id: string
  day: number
  date: string
  cefr: Level
  title: string
  translation: string
  connector_source: string
  source_title: string
  source_url: string
  paragraphs: { text: string; phonetic?: string; translation: string }[]
  words: Word[]
  bridges: { title: string; body: string }[]
  questions: { question: string; options: string[]; answer: number; explanation: string; concept: string }[]
  shadow: string
  prompt: string
  audio?: Record<Speed, AudioTrack>
}
export interface Entry extends Word {
  id: string
  lesson_id: string
  connector_source: string
  mastery_status: 'new' | 'learning' | 'mastered'
}
export interface HistoryEntry {
  lesson_id: string
  comprehension_score: number
  answers: number[]
  missed_grammar: string[]
  writing: string
  shadowed: boolean
  completed_at: string
}
export interface Library {
  tracks: Track[]
  lessons: Lesson[]
  history: HistoryEntry[]
  dictionary: Entry[]
}
export const wordPattern = /[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { useSite } from '../site'
import { Dialog, Tabs, Popover } from 'radix-ui'
import {
  ArrowUpRight,
  Clock3,
  BookOpen,
  NotebookPen,
  Layers3,
  Bookmark,
  Check,
  ChevronRight,
  Minus,
  Plus,
  Landmark,
  Languages,
  X,
  ArrowLeft,
  Share2,
} from 'lucide-react'
import type { Lesson, Track, HistoryEntry, Entry } from '../model'
import { passageParts } from '../text'
import { profiles } from '../languages'
import type { SaveWord, Override } from '../library'
import { lessonHero } from '../illustrations'
import { translatedText } from '../translationQuality'
import { LessonArtwork, NounIllustration } from './Artwork'
import { SourceShelf, SourceBadge, type Sources } from './Sources'
import { useSpeech, type Speech } from './useSpeech'
import { Dock } from './Dock'
import { Practice } from './Practice'
import { ReadingTools, useReadingDisplay, type ReadingDisplay } from './ReadingTools'
import { ErrorLine } from './Common'
import { ReportLesson } from './AccountData'
import { readSetting, saveSetting } from '../storage'
import { launch } from '../launch'
import { ParagraphTranslations, TranslationPicker, useTranslations, WordTranslations } from './Translations'

const phone = '(max-width: 740px)'
const shortScreen = '(max-height: 560px) and (max-width: 1060px)'
const compactQuery = phone + ', ' + shortScreen
function subscribeToSize(update: () => void) {
  const media = window.matchMedia(compactQuery)
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}
const isCompact = () => window.matchMedia(compactQuery).matches

interface Props {
  user?: string
  lesson: Lesson
  track: Track
  dictionary: Entry[]
  saveWord: SaveWord
  completed?: HistoryEntry
  saveProgress: (entry: HistoryEntry, review?: boolean) => Promise<void>
  addTranslation?: (id: string, code: string) => Promise<void>
  today: boolean
  goToday: () => void
  showColumn: () => void
  sources: Sources
  choose: (choice: Override) => void
  extra?: () => void
  sampleBar: ReactNode
  invite: () => void
  about: () => void
}
export function Reader(props: Props) {
  const { t } = useSite()
  const { lesson, track, completed, today, goToday, showColumn } = props
  const hero = lessonHero(lesson, track)
  const [phonetic, setPhonetic] = useState(false)
  const [translate, setTranslate] = useState(false)
  const comparison = useTranslations(lesson, track, props.addTranslation)
  const title =
    translate &&
    translatedText(
      lesson.title,
      lesson.title_translations?.[comparison.language],
      track.target_lang,
      comparison.language,
    )
  const [size, resize] = useState(() => Number(readSetting('pilar.size')) || 1)
  const [tab, setTab] = useState('read')
  const compact = useSyncExternalStore(subscribeToSize, isCompact, () => false)
  const tools = useRef<HTMLDivElement>(null)
  const speech = useSpeech(lesson, track.target_lang, track.language_variant)
  const display = useReadingDisplay(track.target_lang)
  const profile = profiles[track.target_lang]
  const hasPhonetics = lesson.paragraphs.some((p) => p.phonetic)
  function changeTab(value: string) {
    speech.pause()
    setTab(value)
    if (compact) {
      requestAnimationFrame(() => {
        tools.current?.scrollIntoView({ block: 'start' })
        tools.current
          ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
          ?.focus({ preventScroll: true })
      })
    } else if (window.scrollY > 120) {
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
  }
  function changeSize(direction: number) {
    const s = Math.round((size + direction * 0.1) * 10) / 10
    resize(s)
    saveSetting('pilar.size', String(s))
  }
  return (
    <div className="reader" style={{ '--text-scale': size } as CSSProperties}>
      {!today && (
        <button className="text-button back" onClick={goToday}>
          <ArrowLeft />
          {t('Back to today')}
        </button>
      )}
      <div className="lesson-hero">
        <div className="hero-copy">
          <div className="mobile-only progress-row">
            <button className="mobile-progress" onClick={showColumn}>
              <Landmark size={15} /> {t('Drum')} {lesson.day} / {track.total_goal_days}{' '}
              <ChevronRight size={14} />
            </button>
            {compact && (
              <button className="jump-to-reading" onClick={() => changeTab('read')}>
                <BookOpen size={16} /> {t('Read now')}
              </button>
            )}
          </div>
          <div className="meta overline">
            <span className="accent">
              {lesson.extra && t('Extra lesson') + ' · '}
              {t(hero.category)}
            </span>
            <i />
            {lesson.cefr}
            <i />
            <span>
              <Clock3 size={14} />
              {track.cron_schedule.minutes} min
            </span>
          </div>
          <h1
            {...display.target}
            className={lesson.title.length > 23 || /\S{11}/u.test(lesson.title) ? 'long-title' : ''}
          >
            {display.text(lesson.title)}
            {props.user && lesson.audio?.native.provider === 'elevenlabs' && (
              <span className="narration-credit" lang="en" dir="ltr">
                Narration by elevenlabs.io
              </span>
            )}
          </h1>
          <p className="subtitle" lang={title ? comparison.language : track.known_langs[0]} dir="auto">
            {title || lesson.translation}
          </p>
          <SourceBadge lesson={lesson} sources={props.sampleBar ? undefined : props.sources} />
        </div>
        {hero.name === 'history' && (
          <svg width="0" height="0" aria-hidden="true" className="absolute">
            <defs>
              <filter id="lavender-ink" colorInterpolationFilters="sRGB">
                <feColorMatrix
                  type="matrix"
                  values=".53 .43 0 0 .04
                        .30 .54 .13 0 .03
                        .63 .24 0 0 .13
                        0 0 0 1 0"
                />
              </filter>
            </defs>
          </svg>
        )}
        <LessonArtwork
          key={`${props.user}:${lesson.id}:${lesson.artwork}`}
          lesson={lesson}
          user={props.user}
          fallback={hero}
        />
      </div>
      {props.sampleBar ||
        (today && (
          <SourceShelf
            compact={compact}
            sources={props.sources}
            extra={
              props.extra &&
              (() => {
                speech.pause()
                props.extra?.()
              })
            }
            choose={(choice) => {
              speech.pause()
              props.choose(choice)
            }}
            swap={() => {
              speech.pause()
              props.choose({})
            }}
          />
        ))}
      <Tabs.Root ref={tools} value={tab} onValueChange={changeTab}>
        <div className="tools">
          <Tabs.List aria-label="Lesson sections">
            <Tabs.Trigger value="read">
              <BookOpen />
              {t('Reading')}
            </Tabs.Trigger>
            <Tabs.Trigger value="notes">
              <Layers3 />
              <span>{compact ? t('Notes') : t('Keystone notes')}</span>
            </Tabs.Trigger>
            <Tabs.Trigger value="practice">
              <NotebookPen />
              {t('Practice')}
              {completed && <Check size={14} />}
            </Tabs.Trigger>
          </Tabs.List>
          <div className="type-controls" hidden={tab !== 'read'}>
            <button
              className="icon-button"
              title={translate ? 'Hide translations' : 'Show translations'}
              aria-label={t('Translation')}
              aria-pressed={translate}
              onClick={() => setTranslate(!translate)}
            >
              <Languages />
            </button>
            <span className="rule" />
            <Popover.Root>
              <Popover.Trigger className="type-button" aria-label="Aa · Text size">
                Aa
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content className="popover text-adjust" sideOffset={8} align="end">
                  <button
                    className="icon-button"
                    disabled={size <= 0.8}
                    aria-label="Smaller text"
                    onClick={() => changeSize(-1)}
                  >
                    <Minus />
                  </button>
                  {Math.round(size * 100)}%
                  <button
                    className="icon-button"
                    disabled={size >= 1.5}
                    aria-label="Larger text"
                    onClick={() => changeSize(1)}
                  >
                    <Plus />
                  </button>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>
        <Tabs.Content value="read" forceMount hidden={tab !== 'read'}>
          <ReadingTools
            display={display}
            words={lesson.words}
            phonetics={compact && hasPhonetics ? { checked: phonetic, change: setPhonetic } : undefined}
          />
          {translate && <TranslationPicker comparison={comparison} />}
          <Passage {...props} {...{ display, speech, translate, comparison, phonetic, compact }} />
          <div className="end-reading">
            {props.extra && (today || lesson.extra) && (
              <button
                className="text-button"
                onClick={() => {
                  speech.pause()
                  props.extra?.()
                }}
              >
                <Plus /> {t('Request another lesson')}
              </button>
            )}
            <button className="primary" onClick={() => changeTab('practice')}>
              {t('Start practice')} <ChevronRight />
            </button>
          </div>
        </Tabs.Content>
        <Tabs.Content value="notes">
          <div className="notes">
            {lesson.bridges.map((b, i) => (
              <section key={i}>
                <span className="overline accent">
                  {t('Bridge')} 0{i + 1}
                </span>
                <h2 dir="auto">{b.title}</h2>
                <p dir="auto">{b.body}</p>
              </section>
            ))}
            {profile && (
              <section aria-label={profile.name + ' grammar'}>
                <span className="overline accent">{profile.name} grammar</span>
                <h2 {...display.target}>{display.text(profile.example.form)}</h2>
                <p>{profile.example.explanation}</p>
              </section>
            )}
            {props.dictionary.some((e) => e.lesson_id === lesson.id) && (
              <section>
                <h2>{t('Saved in this lesson')}</h2>
                {props.dictionary
                  .filter((e) => e.lesson_id === lesson.id)
                  .map((e) => (
                    <p key={e.id}>
                      <strong {...display.target}>{display.wordText(e)}</strong> ·{' '}
                      <bdi>{e.contextual_translation}</bdi>
                    </p>
                  ))}
              </section>
            )}
            {/^https?:\/\//i.test(lesson.source_url) && (
              <a className="source" href={lesson.source_url} target="_blank" rel="noreferrer">
                {t('Original article')} · {lesson.source_title}
                <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        </Tabs.Content>
        <Tabs.Content forceMount hidden={tab !== 'practice'} value="practice">
          <Practice {...props} display={display} speech={speech} />
        </Tabs.Content>
      </Tabs.Root>
      <footer className="reader-footer">
        <button onClick={props.invite}>
          <Share2 /> {t('Invite a friend')}
        </button>
        {props.user && <ReportLesson user={props.user} lesson={lesson.id} />}
        <button onClick={props.about}>
          {launch.portal ? 'Support Pilar & privacy' : t('About & privacy')}
        </button>
      </footer>
      <Dock
        {...{ speech, phonetic }}
        hasPhonetics={!compact && hasPhonetics}
        change={(value) => {
          setPhonetic(value)
          setTab('read')
        }}
      />
    </div>
  )
}
function Passage({
  lesson,
  track,
  comparison,
  dictionary,
  saveWord,
  speech,
  display,
  translate,
  phonetic,
  compact,
}: Props & {
  speech: Speech
  display: ReadingDisplay
  translate: boolean
  comparison: ReturnType<typeof useTranslations>
  phonetic: boolean
  compact: boolean
}) {
  const { t } = useSite()
  const [index, lookup] = useState<number | null>(null)
  const [saving, pending] = useState(false)
  const [error, setError] = useState('')
  const anchor = useRef<HTMLElement>(null)
  const word = index === null ? null : lesson.words[index]
  const saved = dictionary.find(
    (e) =>
      e.lesson_id === lesson.id &&
      e.cloze_sentence === word?.cloze_sentence &&
      e.source_sentence === word?.source_sentence,
  )
  const learned = new Set(
    dictionary
      .filter((e) => e.mastery_status !== 'mastered' || e.lesson_id === lesson.id)
      .map((e) => e.lemma),
  )
  function open(target: HTMLElement, i: number) {
    speech.pause()
    setError('')
    anchor.current = target
    lookup(i)
  }
  useEffect(() => {
    const el = speech.passage.current
    const scroll = () => el?.style.setProperty('--offset', window.scrollY * 0.14 + 'px')
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  let count = 0
  const onOpenChange = (open: boolean) => {
    if (!open) lookup(null)
  }
  const restoreWord = (event: Event) => {
    event.preventDefault()
    anchor.current?.focus({ preventScroll: true })
  }
  const details = word && (
    <>
      <button className="icon-button close" aria-label="Close word details" onClick={() => lookup(null)}>
        <X />
      </button>
      {compact && <Dialog.Title {...display.target}>{display.wordText(word)}</Dialog.Title>}
      <div className="word-body" tabIndex={compact ? 0 : undefined}>
        <NounIllustration word={word} language={track.target_lang} />
        {!compact && <h2 {...display.target}>{display.wordText(word)}</h2>}
        {display.hasReading(word) && display.wordText(word) !== word.reading && (
          <div className="word-reading" dir="auto">
            {word.reading}
          </div>
        )}
        <WordTranslations
          lesson={lesson}
          comparison={comparison}
          index={index!}
          original={<div {...display.target}>{display.text(word.source_sentence)}</div>}
        />
        <dl>
          <dt>{t('Lemma')}</dt>
          <dd {...display.target}>{display.text(word.lemma)}</dd>
          <dt>{t('Literal')}</dt>
          <dd dir="auto">{word.literal_translation}</dd>
        </dl>
        <p dir="auto">{word.morphology_note}</p>
      </div>
      <ErrorLine error={error} />
      <button
        className="primary"
        disabled={saving || !!saved}
        onClick={async () => {
          pending(true)
          try {
            await saveWord(word, lesson)
          } catch (e) {
            setError((e as Error).message)
          } finally {
            pending(false)
          }
        }}
      >
        {saved ? (
          <>
            <Check />
            {t('Saved to dictionary')}
          </>
        ) : (
          <>
            <Bookmark />
            {t('Save to dictionary')}
          </>
        )}
      </button>
    </>
  )
  return (
    <>
      <div className="passage" ref={speech.passage}>
        {lesson.paragraphs.map((p, j) => {
          // Follow the saved lesson's word boundaries, including earlier editions.
          const tokens = passageParts(p.text, lesson.words, count)
          count += tokens.filter((part) => part.index !== undefined).length
          return (
            <section className="paragraph" key={j}>
              <span className="number">0{j + 1}</span>
              <div>
                <p {...display.target}>
                  {tokens.map(({ text, index: i }) => {
                    if (i === undefined) return display.text(text)
                    const w = lesson.words[i]
                    const surface = display.wordText(w)
                    const reading = display.ruby && display.hasReading(w) && w.reading
                    return (
                      <span
                        key={i}
                        data-token-index={i}
                        data-active="false"
                        role="button"
                        tabIndex={0}
                        data-saved={learned.has(w?.lemma)}
                        data-open={index === i}
                        onClick={(e) => open(e.currentTarget, i)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            open(e.currentTarget, i)
                          }
                        }}
                      >
                        {reading ? (
                          <ruby>
                            {surface}
                            <rt>{reading}</rt>
                          </ruby>
                        ) : (
                          surface
                        )}
                      </span>
                    )
                  })}
                </p>
                {phonetic && p.phonetic && (
                  <div className="phonetic" dir="auto">
                    {p.phonetic}
                  </div>
                )}
                {translate && <ParagraphTranslations comparison={comparison} lesson={lesson} paragraph={p} />}
              </div>
            </section>
          )
        })}
      </div>
      {compact ? (
        <Dialog.Root open={index !== null} onOpenChange={onOpenChange}>
          <Dialog.Portal>
            <Dialog.Overlay className="shade" />
            <Dialog.Content
              className="marginalia word-sheet"
              aria-label="Word details"
              aria-labelledby={undefined}
              aria-describedby={undefined}
              onCloseAutoFocus={restoreWord}
            >
              {details}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <Popover.Root open={index !== null} onOpenChange={onOpenChange}>
          <Popover.Anchor virtualRef={anchor} />
          <Popover.Portal>
            <Popover.Content
              side="top"
              sideOffset={12}
              collisionPadding={{ top: 12, left: 14, right: 14, bottom: 120 }}
              className="popover marginalia"
              aria-label="Word details"
              onCloseAutoFocus={restoreWord}
            >
              {details}
              <Popover.Arrow width={18} height={9} fill="var(--panel)" />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </>
  )
}

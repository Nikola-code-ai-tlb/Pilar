import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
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
import { languages, type SaveWord, type Override } from '../library'
import { lessonHero } from '../illustrations'
import { SourceShelf, SourceBadge, type Sources } from './Sources'
import { useSpeech, type Speech } from './useSpeech'
import { Dock } from './Dock'
import { Practice } from './Practice'
import { ReadingTools, useReadingDisplay, type ReadingDisplay } from './ReadingTools'
import { ErrorLine } from './Common'
import { ReportLesson } from './AccountData'
import { readSetting, saveSetting } from '../storage'
import { launch } from '../launch'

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
  saveProgress: (entry: HistoryEntry) => Promise<void>
  today: boolean
  goToday: () => void
  showColumn: () => void
  sources: Sources
  choose: (choice: Override) => void
  sampleBar: ReactNode
  invite: () => void
  about: () => void
}
export function Reader(props: Props) {
  const { lesson, track, completed, today, goToday, showColumn } = props
  const hero = lessonHero(lesson, track)
  const [phonetic, setPhonetic] = useState(false)
  const [translate, setTranslate] = useState(false)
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
          Back to today
        </button>
      )}
      <div className="lesson-hero">
        <div className="hero-copy">
          <div className="mobile-only progress-row">
            <button className="mobile-progress" onClick={showColumn}>
              <Landmark size={15} /> Drum {lesson.day} / {track.total_goal_days} <ChevronRight size={14} />
            </button>
            {compact && (
              <button className="jump-to-reading" onClick={() => changeTab('read')}>
                <BookOpen size={16} /> Read now
              </button>
            )}
          </div>
          <div className="meta overline">
            <span className="accent">{hero.category}</span>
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
          <p className="subtitle" lang={track.known_langs[0]} dir="auto">
            {lesson.translation}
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
        <img
          key={hero.name}
          className="engraving"
          data-art={hero.name}
          src={hero.src}
          alt=""
          fetchPriority="high"
        />
      </div>
      {props.sampleBar ||
        (today && (
          <SourceShelf
            compact={compact}
            sources={props.sources}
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
              Reading
            </Tabs.Trigger>
            <Tabs.Trigger value="notes">
              <Layers3 />
              <span>
                <span className="wide">Keystone </span>notes
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger value="practice">
              <NotebookPen />
              Practice{completed && <Check size={14} />}
            </Tabs.Trigger>
          </Tabs.List>
          <div className="type-controls" hidden={tab !== 'read'}>
            <button
              className="icon-button"
              title="Show translation"
              aria-label="Translation"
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
          <Passage {...props} {...{ display, speech, translate, phonetic, compact }} />
          <div className="end-reading">
            <button className="primary" onClick={() => changeTab('practice')}>
              Start practice <ChevronRight />
            </button>
          </div>
        </Tabs.Content>
        <Tabs.Content value="notes">
          <div className="notes">
            {lesson.bridges.map((b, i) => (
              <section key={i}>
                <span className="overline accent">Bridge 0{i + 1}</span>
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
                <h2>Saved in this lesson</h2>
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
                Original article · {lesson.source_title}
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
          <Share2 /> Invite a friend
        </button>
        {props.user && <ReportLesson user={props.user} lesson={lesson.id} />}
        <button onClick={props.about}>{launch.portal ? 'Support Pilar & privacy' : 'About & privacy'}</button>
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
  phonetic: boolean
  compact: boolean
}) {
  const [index, lookup] = useState<number | null>(null)
  const [saving, pending] = useState(false)
  const [error, setError] = useState('')
  const anchor = useRef<HTMLElement>(null)
  const word = index === null ? null : lesson.words[index]
  const locales = Object.keys(lesson.sentence_translations || {})
  const [language, setLanguage] = useState(
    locales.includes(track.known_langs[0]) ? track.known_langs[0] : locales[0] || track.known_langs[0],
  )
  const translated = word && lesson.sentence_translations?.[language]?.[word.source_sentence]
  const meaning = index === null ? null : lesson.word_translations?.[language]?.[index]
  const sample = word && lesson.paragraphs.find((p) => p.text.includes(word.source_sentence))
  const aligned = sample && sample.text.split(/(?<=[.!?])\s+/)
  const equivalents = sample && sample.translation.split(/(?<=[.!?])\s+/)
  const sentence =
    translated ||
    (word &&
      aligned &&
      equivalents &&
      aligned.length === equivalents.length &&
      equivalents[aligned.indexOf(word.source_sentence)])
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
        {!compact && <h2 {...display.target}>{display.wordText(word)}</h2>}
        {display.hasReading(word) && display.wordText(word) !== word.reading && (
          <div className="word-reading" dir="auto">
            {word.reading}
          </div>
        )}
        {locales.length > 1 && (
          <select
            className="lookup-language"
            aria-label="Translation language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            {locales.map((code) => (
              <option key={code} value={code}>
                {languages[code] || code}
              </option>
            ))}
          </select>
        )}
        <div className="context" lang={language} dir="auto">
          {meaning || word.contextual_translation}
        </div>
        {sentence && (
          <div className="sentence-meaning">
            <b>In this sentence</b>
            <div {...display.target}>{display.text(word.source_sentence)}</div>
            <p lang={language} dir="auto">
              {sentence}
            </p>
          </div>
        )}
        <dl>
          <dt>Lemma</dt>
          <dd {...display.target}>{display.text(word.lemma)}</dd>
          <dt>Literal</dt>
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
            Saved to dictionary
          </>
        ) : (
          <>
            <Bookmark />
            Save to dictionary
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
                {translate && (
                  <div className="translation" dir="auto" lang={track.known_langs[0]}>
                    {p.translation}
                  </div>
                )}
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

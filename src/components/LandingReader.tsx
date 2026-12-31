import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Popover, Tabs } from 'radix-ui'
import recordings from '../content/starters.json'
import { usePreviewDictionary } from '../previewDictionary'
import { useSite } from '../site'
import { starterContent } from '../starter'
import { passageParts } from '../text'

const lesson = starterContent('es')
const track = recordings.es.native
const stamp = (seconds: number) => '0:' + String(Math.floor(seconds)).padStart(2, '0')
const bars = [
  28, 52, 38, 72, 60, 44, 84, 66, 34, 58, 76, 48, 30, 64, 88, 54, 40, 74, 62, 36, 80, 56, 42, 70, 50, 32, 68,
  86, 46, 60, 38, 72, 54, 44, 66, 30, 52, 78, 48, 36, 62, 44, 30, 50, 26,
]

function Icon({
  children,
  size = 15,
  weight = 1.5,
  className = '',
}: {
  children: ReactNode
  size?: number
  weight?: number
  className?: string
}) {
  return (
    <svg
      className={'icon ' + className}
      style={{ width: size, height: size }}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

function LessonHeader() {
  const { t, languageName } = useSite()
  return (
    <>
      <div className="lesson-head">
        <div>
          <div className="lesson-meta">
            <span className="lesson-cat">{t(lesson.source_topic)}</span>
            <span className="lesson-level">A1</span>
            <span className="lesson-time">
              <Icon size={12} weight={1.6}>
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15.5 14" />
              </Icon>
              {t('3 min')}
            </span>
          </div>
          <h2 className="lesson-title" lang="es">
            {lesson.title}
          </h2>
          <p className="lesson-subtitle" lang="en">
            {lesson.translation}
          </p>
          <div className="lesson-source" lang="en">
            <Icon size={14}>
              <polygon points="12 3 3 8 21 8 12 3" />
              <path d="M6 8v10M10 8v10M14 8v10M18 8v10M3 18h18M2 21h20" />
            </Icon>
            <span>{lesson.connector_source}</span>
            <span className="sep">›</span>
            <a href={lesson.source_url} target="_blank" rel="noopener noreferrer">
              <span>{lesson.source_title}</span>
              <Icon size={12} weight={1.6}>
                <path d="M7 17 17 7M9 7h8v8" />
              </Icon>
            </a>
          </div>
        </div>
        <div className="lesson-art">
          <img className="parthenon-img" src="/landing/parthenon.webp" alt="" />
        </div>
      </div>
      <div className="sample-card">
        <div>
          <div className="sample-label">{t('Free sample')}</div>
          <p className="sample-desc">{t('Press play to listen. Tap a word to see what it means.')}</p>
        </div>
        <div className="sample-select-wrap">
          <select
            className="sample-select"
            aria-label={t('Sample language')}
            value="es"
            onChange={(event) => location.assign('/?sample=' + event.target.value)}
          >
            {['es', 'fr', 'it', 'de', 'ru'].map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
          <Icon className="sample-select-chevron" size={12} weight={1.75}>
            <polyline points="6 9 12 15 18 9" />
          </Icon>
        </div>
      </div>
    </>
  )
}

function Passage({
  active,
  translated,
  large,
  pause,
}: {
  active: number
  translated: boolean
  large: boolean
  pause: () => void
}) {
  const { t } = useSite()
  const { isSaved, toggleSaved, saveFailed } = usePreviewDictionary()
  const anchor = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState<number | null>(null)
  const word = selected === null ? null : lesson.words[selected]
  let offset = 0
  return (
    <>
      <div className="lesson-progress-rail" aria-hidden="true" />
      {lesson.paragraphs.map((paragraph, i) => {
        const parts = passageParts(paragraph.text, lesson.words, offset)
        offset += parts.filter((part) => part.index !== undefined).length
        return (
          <div className="lesson-sentence" key={i}>
            <span className="sentence-num">0{i + 1}</span>
            <div>
              <p
                className="sentence-text"
                lang="es"
                style={large ? { fontSize: 21, lineHeight: '28px' } : undefined}
              >
                {parts.map(({ text, index }) =>
                  index === undefined ? (
                    text
                  ) : (
                    <button
                      key={index}
                      className={
                        'word-token' +
                        (active === index ? ' is-playing' : '') +
                        (isSaved(index) ? ' is-saved' : '')
                      }
                      aria-haspopup="dialog"
                      aria-expanded={selected === index}
                      onClick={(event) => {
                        pause()
                        anchor.current = event.currentTarget
                        select(index)
                      }}
                    >
                      {text}
                    </button>
                  ),
                )}
              </p>
              <p className="phonetics-line" lang="en">
                {paragraph.phonetic}
              </p>
              {translated && (
                <p className="phonetics-line" lang="en" style={{ display: 'block' }}>
                  {paragraph.translation}
                </p>
              )}
            </div>
          </div>
        )
      })}
      {word && selected !== null && (
        <Popover.Root
          open
          onOpenChange={(open) => {
            if (!open) select(null)
          }}
        >
          <Popover.Anchor virtualRef={anchor} />
          <Popover.Content
            className="word-popover is-open"
            aria-label={t('Word definition')}
            align="start"
            sideOffset={8}
            collisionPadding={12}
            onEscapeKeyDown={() => anchor.current?.focus({ preventScroll: true })}
          >
            <div className="popover-word">
              <span lang="es">{word.word_surface}</span>
              <span className="popover-pos" lang="en">
                {word.morphology_note}
              </span>
            </div>
            <p className="popover-meaning" lang="en">
              {word.literal_translation}
              {word.contextual_translation !== word.literal_translation &&
                ' · ' + word.contextual_translation}
            </p>
            <button
              className="popover-save"
              aria-pressed={isSaved(selected)}
              onClick={() => toggleSaved(selected)}
            >
              {t(isSaved(selected) ? 'Saved to dictionary' : 'Save to dictionary')}
            </button>
            {saveFailed && (
              <p role="alert" className="sample-desc">
                {t('Couldn’t update your dictionary in this browser.')}
              </p>
            )}
          </Popover.Content>
        </Popover.Root>
      )}
    </>
  )
}

function AudioPreview({
  audio,
  highlight,
  phonetics,
  togglePhonetics,
}: {
  audio: RefObject<HTMLAudioElement | null>
  highlight: (index: number) => void
  phonetics: boolean
  togglePhonetics: () => void
}) {
  const { t } = useSite()
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [time, setTime] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [repeat, setRepeat] = useState(false)
  const progress = time / track.duration
  // Media timeupdate events can skip short words in this eleven-second sample.
  useEffect(() => {
    const player = audio.current
    if (!playing || !player) return
    let frame: number
    const tick = () => {
      const seconds = player.currentTime
      setTime(seconds)
      highlight(track.starts.findLastIndex((start) => start <= seconds))
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(frame)
      highlight(-1)
    }
  }, [playing, audio, highlight])
  function seek(seconds: number) {
    if (!audio.current) return
    audio.current.currentTime = seconds
    setTime(seconds)
  }
  function toggle() {
    const player = audio.current
    if (!player) return
    if (!player.paused) return player.pause()
    if (time >= track.duration) seek(0)
    if (failed) player.load()
    setFailed(false)
    player.playbackRate = speed
    player.play().catch((error) => {
      if (error.name !== 'AbortError') setFailed(true)
    })
  }
  return (
    <div className="audio-bar">
      <audio
        ref={audio}
        src={track.url}
        preload="none"
        loop={repeat}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => seek(0)}
      />
      <div className="audio-controls">
        <button className="audio-skip" aria-label={t('Restart audio')} onClick={() => seek(0)}>
          <Icon weight={1.6}>
            <path d="M6 6v12" />
            <polygon points="18 6 9 12 18 18 18 6" fill="currentColor" />
          </Icon>
        </button>
        <button
          className="audio-play-btn"
          onClick={toggle}
          aria-label={t(failed ? 'Retry audio' : playing ? 'Pause Spanish' : 'Hear a sample')}
        >
          <svg
            className="icon"
            style={{ width: 16, height: 16, marginLeft: playing ? 0 : 2 }}
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="none"
            aria-hidden="true"
          >
            {playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <polygon points="6 4 20 12 6 20 6 4" />}
          </svg>
        </button>
        <button
          className="audio-skip"
          aria-label={t('Skip forward')}
          onClick={() => seek(Math.min(track.duration, time + 3))}
        >
          <Icon weight={1.6}>
            <path d="M18 6v12" />
            <polygon points="6 6 15 12 6 18 6 6" fill="currentColor" />
          </Icon>
        </button>
      </div>
      <span className="audio-time">{stamp(time)}</span>
      <div className="waveform-track">
        {bars.map((height, i) => (
          <span
            key={i}
            className={'wave-bar' + (i < Math.round(progress * bars.length) ? ' is-played' : '')}
            style={{ height: height + '%' }}
          />
        ))}
        <div className="wave-playhead" style={{ left: progress * 100 + '%' }} />
        <input
          type="range"
          aria-label={t('Audio progress')}
          aria-valuetext={stamp(time)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0,
            cursor: 'pointer',
          }}
          min={0}
          max={track.duration}
          step={0.01}
          value={time}
          onChange={(event) => seek(event.target.valueAsNumber)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault()
              seek(Math.max(0, Math.min(track.duration, time + (event.key === 'ArrowRight' ? 1 : -1))))
            }
          }}
        />
      </div>
      <span className="audio-time">{stamp(track.duration)}</span>
      <div className="speed-group" role="group" aria-label={t('Playback speed')}>
        {[0.75, 1, 1.25].map((rate) => (
          <button
            key={rate}
            className={'speed-chip' + (speed === rate ? ' is-active' : '')}
            aria-pressed={speed === rate}
            onClick={() => {
              setSpeed(rate)
              if (audio.current) audio.current.playbackRate = rate
            }}
          >
            {rate === 1 ? '1.0' : rate}×
          </button>
        ))}
      </div>
      <button
        className={'audio-repeat' + (repeat ? ' is-active' : '')}
        aria-label={t('Repeat audio')}
        aria-pressed={repeat}
        onClick={() => setRepeat(!repeat)}
      >
        <Icon>
          <path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />
        </Icon>
      </button>
      <button className="phonetics-toggle" aria-pressed={phonetics} onClick={togglePhonetics}>
        <span>{t('Phonetics')}</span>
        <span className="toggle-switch" aria-hidden="true" />
      </button>
      {failed && (
        <p role="alert" className="sample-desc">
          {t('Retry audio')}
        </p>
      )}
    </div>
  )
}

const tabs = [
  [
    'reading',
    'Reading',
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22V5.5zM22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2V5.5z" />,
  ],
  ['keystone', 'Keystone notes', <path d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 18l9 5 9-5" />],
  [
    'practice',
    'Practice',
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8.5 12.5 11 15 16 9.5" />
    </>,
  ],
] as const

export function LandingReader({ paused, close }: { paused: boolean; close: () => void }) {
  const { t } = useSite()
  const audio = useRef<HTMLAudioElement>(null)
  const [active, highlight] = useState(-1)
  const [tab, setTab] = useState('reading')
  const [large, setLarge] = useState(false)
  const [translated, setTranslated] = useState(false)
  const [phonetics, setPhonetics] = useState(false)
  const [answer, setAnswer] = useState<number | null>(null)
  useEffect(() => {
    if (paused) audio.current?.pause()
  }, [paused])
  useEffect(() => {
    const player = audio.current
    return () => player?.pause()
  }, [])
  return (
    <div className="reader-wrap">
      <Tabs.Root
        className="reader-window"
        role="region"
        aria-label={t('Free sample')}
        value={tab}
        onValueChange={(next) => {
          audio.current?.pause()
          setTab(next)
        }}
      >
        <LessonHeader />
        <div className="reader-tabs-row">
          <Tabs.List className="reader-tabs" aria-label={t('Free sample')}>
            {tabs.map(([value, label, icon]) => (
              <Tabs.Trigger
                key={value}
                value={value}
                className={'reader-tab' + (tab === value ? ' is-active' : '')}
              >
                <Icon>{icon}</Icon>
                <span>{t(label)}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <div className="reader-tools">
            <button
              id="toggleTranslateHint"
              title={t('Show English translation')}
              aria-label={t('Show English translation')}
              aria-pressed={translated}
              onClick={() => {
                setTab('reading')
                setTranslated(!translated)
              }}
            >
              <Icon>
                <path d="M4 6h10M9 4v2M6 6c0 4.5 2.5 7.5 6 9M12 6c-.5 3.5-2.5 6.5-6 9M14 19l3.5-9 3.5 9M15.2 16h4.6" />
              </Icon>
            </button>
            <button
              id="toggleFontSize"
              title={t('Toggle text size')}
              aria-label={t('Toggle text size')}
              style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}
              aria-pressed={large}
              onClick={() => {
                setTab('reading')
                setLarge(!large)
              }}
            >
              Aa
            </button>
          </div>
        </div>
        <Tabs.Content value="reading" className={'lesson-body' + (phonetics ? ' show-phonetics' : '')}>
          <Passage
            active={active}
            translated={translated}
            large={large}
            pause={() => audio.current?.pause()}
          />
        </Tabs.Content>
        <Tabs.Content
          value="keystone"
          className={'reader-alt-pane' + (tab === 'keystone' ? ' is-active' : '')}
        >
          <div className="keystone-grid" lang="en">
            <div className="keystone-item">
              <strong lang="es">Hasta el techo</strong>
              <span>
                “Even the roof” — <em lang="es">hasta</em> introduces a surprising extent or detail.
              </span>
            </div>
            <div className="keystone-item">
              <strong lang="es">era de mármol blanco</strong>
              <span>
                Imperfect tense of <em lang="es">ser</em> (<em lang="es">era</em>) describing a lasting
                material in the past.
              </span>
            </div>
          </div>
        </Tabs.Content>
        <Tabs.Content
          value="practice"
          className={'reader-alt-pane' + (tab === 'practice' ? ' is-active' : '')}
        >
          <div className="practice-card">
            <p className="practice-q" lang="es">
              ¿De qué material era el techo del Partenón?
            </p>
            <div className="practice-opts" lang="es">
              {['De mármol blanco', 'De madera', 'De bronce'].map((option, i) => (
                <button
                  key={option}
                  className={'practice-opt' + (i === 0 && answer === 0 ? ' is-correct' : '')}
                  aria-pressed={answer === i}
                  onClick={() => setAnswer(i)}
                >
                  {option}
                </button>
              ))}
            </div>
            <p className="practice-feedback" role="status">
              {answer !== null &&
                (answer === 0 ? (
                  <>
                    {t('Correct.')} <span lang="es">“Hasta el techo era de mármol blanco.”</span>
                  </>
                ) : (
                  t('Try again — check sentence 01.')
                ))}
            </p>
          </div>
        </Tabs.Content>
        <AudioPreview
          audio={audio}
          highlight={highlight}
          phonetics={phonetics}
          togglePhonetics={() => {
            setTab('reading')
            setPhonetics(!phonetics)
          }}
        />
        <div className="reader-bottom-bar">
          <span className="reader-mini-brand">
            <Icon size={14} weight={1.7}>
              <path d="M4 4h16M7 7v11M12 7v11M17 7v11M4 21h16" />
            </Icon>
            Pilar
          </span>
          <div className="reader-mini-links">
            <a href="/?sample=es">{t('Daily lesson')}</a>
            <a href="/?sample=es&view=dictionary">{t('Dictionary')}</a>
            <a href="/?sample=es&view=history">{t('History')}</a>
          </div>
          <button className="reader-close" aria-label={t('Close sample')} onClick={close}>
            ×
          </button>
        </div>
      </Tabs.Root>
    </div>
  )
}

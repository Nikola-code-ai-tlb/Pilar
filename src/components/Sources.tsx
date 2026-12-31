import { useSite } from '../site'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Atom,
  BookOpenText,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Landmark,
  LoaderCircle,
  Newspaper,
  Plus,
  Radio,
  RefreshCw,
  Rocket,
  SlidersHorizontal,
  Telescope,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Undo2,
} from 'lucide-react'
import {
  connectors,
  topicGroups,
  type ConnectorId,
  type Lesson,
  type SourceState,
  type Topic,
  type Track,
} from '../model'
import type { Override, Settings } from '../library'
import { Modal, ErrorLine } from './Common'

const icons = {
  acropolis: Landmark,
  unesco: Globe2,
  smithsonian: Telescope,
  sciencedaily: Atom,
  bbc: Newspaper,
  bbc_sport: Trophy,
  espn: Trophy,
  sky: Radio,
  nasa: Rocket,
  cnbc: ChartNoAxesCombined,
  aljazeera: Globe2,
  guardian: Newspaper,
  gutenberg: BookOpenText,
  custom: Plus,
}
const categories: Partial<Record<Topic, string>> = {
  'History & Archaeology': 'History',
  'Science & Nature': 'Science',
  'Everyday Culture': 'Culture',
  'World News': 'News',
  Technology: 'Tech',
}

function topicLabel(topics: readonly Topic[], translate: (topic: Topic) => string) {
  const top = topics.slice(0, 2).map((topic) => {
    const name = translate(topic)
    return name === topic ? categories[topic] || topic : name
  })
  return top.join(' · ') + (topics.length > 2 ? ' +' + (topics.length - 2) : '')
}

export function useSources(track: Track, save: (settings: Settings) => void) {
  const [hidden, setHidden] = useState(false)
  const [filter, showFilter] = useState(false)
  const [undo, setUndo] = useState<{ id: ConnectorId; prior: SourceState; track: string } | null>(null)
  const settings = { source_preferences: track.source_preferences || {}, topic_tags: track.topic_tags || [] }
  function status(id: ConnectorId) {
    return settings.source_preferences[id] || 'active'
  }
  function set(id: ConnectorId, value: SourceState) {
    if (value === 'hidden') setUndo({ id, prior: status(id), track: track.id })
    else if (undo?.id === id) setUndo(null)
    save({ ...settings, source_preferences: { ...settings.source_preferences, [id]: value } })
  }
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 6500)
    return () => clearTimeout(timer)
  }, [undo])
  const toast = undo && undo.track === track.id && status(undo.id) === 'hidden' && (
    <div className="source-toast" role="status">
      Source hidden from future lessons.
      <button type="button" onClick={() => set(undo.id, undo.prior)}>
        <Undo2 size={15} />
        Undo
      </button>
    </div>
  )
  return { settings, save, hidden, setHidden, filter, showFilter, status, set, toast }
}
export type Sources = ReturnType<typeof useSources>
type Choose = (choice: Override) => void

function Feedback({ id, sources }: { id: ConnectorId; sources: Sources }) {
  const { t } = useSite()
  const like = t('Show more lessons from this source')
  const hide = t("Don't use this source")
  const { set, status } = sources
  const state = status(id)
  if (state === 'hidden')
    return (
      <button type="button" className="restore" onClick={() => set(id, 'active')}>
        <Undo2 size={14} />
        {t('Restore')}
      </button>
    )
  const liked = state === 'prioritized'
  return (
    <div className="feedback">
      <button
        type="button"
        aria-label={like}
        title={like}
        aria-pressed={liked}
        onClick={() => set(id, liked ? 'active' : 'prioritized')}
      >
        <ThumbsUp fill={liked ? 'currentColor' : 'none'} />
      </button>
      <button type="button" aria-label={hide} title={hide} onClick={() => set(id, 'hidden')}>
        <ThumbsDown />
      </button>
    </div>
  )
}

export function SourceBadge({ lesson, sources }: { lesson: Lesson; sources?: Sources }) {
  const id = lesson.connector_id || connectors.find((c) => c.title === lesson.connector_source)?.id
  const Icon = id && id !== 'custom' ? icons[id] : BookOpenText
  const linked = /^https?:\/\//i.test(lesson.source_url)
  const content = (
    <>
      <Icon />
      <strong>{lesson.connector_source}</strong>
      <span aria-hidden="true">·</span>
      <span className="credit-title">{lesson.source_title}</span>
      {linked && <ArrowUpRight />}
    </>
  )
  return (
    <div className="credit" role="group" aria-label="Lesson source">
      {linked ? (
        <a
          className="credit-link"
          href={lesson.source_url}
          target="_blank"
          rel="noreferrer"
          title={lesson.source_title}
        >
          {content}
        </a>
      ) : (
        <span className="credit-link" title={lesson.source_title}>
          {content}
        </span>
      )}
      {id && sources && <Feedback id={id} sources={sources} />}
    </div>
  )
}

export function SourceShelf({
  compact,
  sources,
  choose,
  first,
  swap,
  extra,
}: {
  compact?: boolean
  sources: Sources
  choose: Choose
  first?: Override
  swap?: () => void
  extra?: () => void
}) {
  const { t } = useSite()
  const row = useRef<HTMLDivElement>(null)
  const [expanded, expand] = useState(false)
  const { settings, hidden, setHidden, status, filter, showFilter } = sources
  const tags = settings.topic_tags
  const matches = (c: (typeof connectors)[number]) => c.tags.some((t) => tags.includes(t))
  const muted = connectors.filter((c) => status(c.id) === 'hidden')
  const visible = connectors.filter((c) => (hidden ? status(c.id) === 'hidden' : status(c.id) !== 'hidden'))
  const list = visible.sort(
    (a, b) =>
      Number(matches(b)) - Number(matches(a)) ||
      Number(status(b.id) === 'prioritized') - Number(status(a.id) === 'prioritized') ||
      Number(b.id === 'custom') - Number(a.id === 'custom'),
  )
  const eligible = connectors.some(
    (c) => c.id !== 'custom' && status(c.id) !== 'hidden' && (!tags.length || matches(c)),
  )
  useEffect(() => {
    if (!muted.length) setHidden(false)
  }, [muted.length, setHidden])
  function scroll(direction: number) {
    const strip = row.current
    if (!strip) return
    const distance = (strip.firstElementChild?.getBoundingClientRect().width || 212) + 10
    const end = strip.scrollWidth - strip.clientWidth
    strip.scrollTo({
      left:
        direction > 0 && strip.scrollLeft >= end - 2
          ? 0
          : direction < 0 && strip.scrollLeft < 2
            ? end
            : strip.scrollLeft + distance * direction,
      behavior: 'smooth',
    })
  }
  const topicButton = (
    <button type="button" onClick={() => showFilter(!filter)} aria-expanded={filter}>
      <SlidersHorizontal size={15} />
      {t('Topics')}
      {tags.length > 0 ? ' (' + tags.length + ')' : ''}
    </button>
  )
  return (
    <section className="source-shelf" aria-label="Reading sources">
      {compact && (
        <div className="source-shortcuts">
          <button type="button" onClick={() => expand(!expanded)} aria-expanded={expanded}>
            <SlidersHorizontal size={16} />
            {t('Sources')}
            <ChevronDown size={16} />
          </button>
          {expanded && topicButton}
          {!expanded && status('custom') !== 'hidden' && (
            <button
              type="button"
              aria-label="Paste article URL or custom text"
              onClick={() => choose({ connector_id: 'custom' })}
            >
              <Plus size={16} />
              {t('Paste article')}
            </button>
          )}
        </div>
      )}
      {!eligible && (
        <small role="status">
          Daily lessons are paused. Restore a source or broaden your topics to resume.
        </small>
      )}
      <div hidden={compact && !expanded}>
        <div className="source-tools">
          {!compact && <h2 className="overline">{t('Sources')}</h2>}
          {!compact && topicButton}
          {muted.length > 0 && (
            <button
              type="button"
              className="hidden-toggle"
              aria-pressed={hidden}
              onClick={() => setHidden(!hidden)}
            >
              {t(hidden ? 'Show active sources' : 'Show hidden sources')}
            </button>
          )}
          <div className="shelf-actions">
            {extra && (
              <button type="button" className="extra-action" onClick={extra}>
                <Plus size={15} />
                {t('Extra lesson')}
              </button>
            )}
            {swap && (
              <button type="button" className="swap-action" onClick={swap} disabled={!eligible}>
                <RefreshCw size={15} />
                {t('Swap source')}
              </button>
            )}
            <div className="scroll-cards">
              <button type="button" aria-label="Previous sources" onClick={() => scroll(-1)}>
                <ChevronLeft />
              </button>
              <button type="button" aria-label="Next sources" onClick={() => scroll(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>
        {filter && (
          <div className="topic-box">
            <div className="topic-intro">
              <p>{t('Pick topics for daily lessons or leave all clear to favor your learning path.')}</p>
              {tags.length > 0 && (
                <button type="button" onClick={() => sources.save({ ...settings, topic_tags: [] })}>
                  {t('Clear all')}
                </button>
              )}
            </div>
            {Object.entries(topicGroups).map(([label, group]) => (
              <fieldset key={label}>
                <legend>{t(label as keyof typeof topicGroups)}</legend>
                <div>
                  {group.map((topic) => (
                    <button
                      type="button"
                      key={topic}
                      aria-pressed={tags.includes(topic)}
                      onClick={() =>
                        sources.save({
                          ...settings,
                          topic_tags: tags.includes(topic)
                            ? tags.filter((v) => v !== topic)
                            : [...tags, topic],
                        })
                      }
                    >
                      {tags.includes(topic) && <Check size={14} />}
                      {t(topic)}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            {tags.length > 0 && (
              <p>{t('Matching sources come first. Pick another source for a one-time change.')}</p>
            )}
          </div>
        )}
        <div className="source-row" ref={row} key={String(hidden) + tags.join()}>
          {list.map((c) => {
            const Icon = icons[c.id]
            const state = status(c.id)
            const custom = c.id === 'custom'
            const selectedTopics = c.tags.filter((t) => tags.includes(t))
            const chosen = first && (first.connector_id === c.id || (!!first.custom && custom))
            const title = custom ? t('Paste article') : c.title
            return (
              <article
                aria-label={c.title}
                key={c.id}
                data-state={state}
                data-id={c.id}
                className={'source-card' + (chosen ? ' selected' : '')}
              >
                <button
                  type="button"
                  className="source-pick"
                  disabled={state === 'hidden'}
                  onClick={() => choose({ connector_id: c.id })}
                  title={
                    custom
                      ? t('Paste article') + ' · ' + t('URL or custom text')
                      : t(first ? 'Use for first lesson' : 'Swap source') +
                        ' · ' +
                        title +
                        ' · ' +
                        c.tags.map((tag) => t(tag)).join(', ')
                  }
                >
                  <span className="publisher-mark">{chosen ? <Check /> : <Icon />}</span>
                  <span>
                    <b>
                      {!custom && <span className="sr-only">{first ? 'Start with ' : 'Read from '}</span>}
                      {title}
                    </b>
                    <span>
                      {custom
                        ? t('URL or custom text')
                        : topicLabel(selectedTopics.length ? selectedTopics : c.tags, t)}
                    </span>
                  </span>
                </button>
                <div className="card-foot">
                  <span className="source-state">
                    {t(state === 'active' ? 'Active' : state === 'hidden' ? 'Hidden' : 'Prioritized')}
                  </span>
                  <Feedback id={c.id} sources={sources} />
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function CustomSource({
  initial,
  notice,
  submit,
  close,
  busy,
  error,
}: {
  initial?: Override
  notice?: React.ReactNode
  submit: Choose
  close: () => void
  busy: boolean
  error: string
}) {
  const { t } = useSite()
  const sampleText = t('Our team scored twice in the last minute. The crowd stood up and cheered.')
  const [text, setText] = useState(initial?.custom?.text || '')
  const [url, setURL] = useState(initial?.custom?.url || '')
  const [mode, setMode] = useState(text ? 'text' : 'url')
  const raw = mode === 'text'
  const passage = text
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\u200b\uFEFF]/gu, '')
    .trim()
  const linkOnly = /^https?:\/\/\S+$/i.test(passage)
  const valid = raw
    ? !linkOnly && passage.length >= 20 && text.trim().length <= 50000 && /\p{L}/u.test(passage)
    : !!url.trim()
  const [lastRequest, setLastRequest] = useState('')
  const current = raw ? text : url
  return (
    <Modal title={t('Paste an article')} caption={t('Single lesson')} close={close}>
      <form
        className="flow"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (!valid || busy) return
          setLastRequest(current)
          submit({ custom: raw ? { text: text.trim() } : { url: url.trim() } })
        }}
      >
        <div className="levels">
          <button disabled={busy} type="button" aria-pressed={!raw} onClick={() => setMode('url')}>
            {t('Article URL')}
          </button>
          <button disabled={busy} type="button" aria-pressed={raw} onClick={() => setMode('text')}>
            {t('Custom text')}
          </button>
        </div>
        {raw ? (
          <div>
            <label>
              {t('Article text')}
              <textarea
                autoFocus
                required
                aria-describedby="source-help source-count"
                disabled={busy}
                rows={5}
                value={text}
                placeholder={sampleText}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <small id="source-count">
              {text.trim().length.toLocaleString('en-US')} / 50,000 {t('characters')} · {t('Minimum 20')}
            </small>
            <small id="source-help">
              {t(
                'Paste a passage or write a few sentences. Put key details first. A topic or question alone won’t start a web search.',
              )}
            </small>
            {text && !valid && (
              <small role="status">
                {t(
                  linkOnly
                    ? 'Switch to Article URL to use a link.'
                    : text.trim().length > 50000
                      ? 'Shorten the passage to 50,000 characters or fewer.'
                      : 'Include at least 20 characters of readable text. Repeated spaces count once.',
                )}
              </small>
            )}
            {!text && (
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => setText(sampleText)}
              >
                {t('Use this example')}
              </button>
            )}
          </div>
        ) : (
          <div>
            <label>
              {t('Public article URL')}
              <input
                autoFocus
                disabled={busy}
                type="url"
                aria-describedby="source-help"
                required
                pattern="[hH][tT][tT][pP][sS]?://.+"
                maxLength={4096}
                placeholder="https://science.nasa.gov/moon/facts/"
                value={url}
                onChange={(e) => setURL(e.target.value)}
              />
            </label>
            <small id="source-help">
              {t(
                'Paste one public HTTP or HTTPS link up to 4,096 characters. For PDFs, videos or articles behind a login, use Custom text.',
              )}
            </small>
          </div>
        )}
        <small>
          {t(
            'AI adapts an excerpt for one lesson and may save the link or part of the text. Only share material you can use and leave out private details.',
          )}
        </small>
        {notice}
        <ErrorLine error={lastRequest === current ? error : ''} />
        <button className="primary" disabled={busy || !valid}>
          {busy ? (
            <>
              <LoaderCircle className="spinning" />
              {t('Preparing lesson…')}
            </>
          ) : initial ? (
            t('Use for first lesson')
          ) : (
            t('Create lesson')
          )}
        </button>
      </form>
    </Modal>
  )
}

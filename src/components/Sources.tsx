import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Atom,
  BookOpenText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Landmark,
  LoaderCircle,
  Newspaper,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Telescope,
  ThumbsDown,
  ThumbsUp,
  Undo2,
} from 'lucide-react'
import { connectors, topics, type ConnectorId, type Lesson, type SourceState, type Track } from '../model'
import type { Override, Settings } from '../library'
import { Modal, ErrorLine } from './Common'

const icons = {
  acropolis: Landmark,
  unesco: Globe2,
  smithsonian: Telescope,
  sciencedaily: Atom,
  bbc: Newspaper,
  guardian: Newspaper,
  gutenberg: BookOpenText,
  custom: Plus,
}
const categories = {
  'History & Archaeology': 'History',
  'Science & Nature': 'Science',
  'Everyday Culture': 'Culture',
  'World News': 'News',
  Geography: 'Geography',
  Literature: 'Literature',
  Technology: 'Tech',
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
const like = 'Show more lessons from this source'
const hide = "Don't use this source"

function Feedback({ id, sources }: { id: ConnectorId; sources: Sources }) {
  const { set, status } = sources
  const state = status(id)
  if (state === 'hidden')
    return (
      <button type="button" className="restore" onClick={() => set(id, 'active')}>
        <Undo2 size={14} />
        Restore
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
}: {
  compact?: boolean
  sources: Sources
  choose: Choose
  first?: Override
  swap?: () => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const [expanded, expand] = useState(false)
  const { settings, hidden, setHidden, status, filter, showFilter } = sources
  const tags = settings.topic_tags
  const muted = connectors.filter((c) => status(c.id) === 'hidden')
  const visible = connectors.filter((c) => (hidden ? status(c.id) === 'hidden' : status(c.id) !== 'hidden'))
  const list = visible.sort(
    (a, b) =>
      Number(status(b.id) === 'prioritized') - Number(status(a.id) === 'prioritized') ||
      Number(b.id === 'custom') - Number(a.id === 'custom'),
  )
  const eligible = connectors.some(
    (c) =>
      c.id !== 'custom' &&
      status(c.id) !== 'hidden' &&
      (!tags.length || c.tags.some((t) => tags.includes(t))),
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
  return (
    <section className="source-shelf" aria-label="Reading sources">
      {compact && (
        <div className="source-shortcuts">
          <button type="button" onClick={() => expand(!expanded)} aria-expanded={expanded}>
            <SlidersHorizontal size={16} />
            Sources
            <ChevronDown size={16} />
          </button>
          {!expanded && status('custom') !== 'hidden' && (
            <button
              type="button"
              aria-label="Paste article URL or custom text"
              onClick={() => choose({ connector_id: 'custom' })}
            >
              <Plus size={16} />
              Paste article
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
          {!compact && <h2 className="overline">Sources</h2>}
          <button type="button" onClick={() => showFilter(!filter)} aria-expanded={filter}>
            <SlidersHorizontal size={15} />
            Topics{tags.length > 0 ? ' (' + tags.length + ')' : ''}
          </button>
          {muted.length > 0 && (
            <button
              type="button"
              className="hidden-toggle"
              aria-pressed={hidden}
              onClick={() => setHidden(!hidden)}
            >
              {hidden ? 'Show active sources' : 'Show hidden sources'}
            </button>
          )}
          <div className="shelf-actions">
            {swap && (
              <button type="button" className="swap-action" onClick={swap} disabled={!eligible}>
                <RefreshCw size={15} />
                Swap source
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
            <p>Choose topics for daily lessons. Leave all unselected to favor your learning path.</p>
            <div>
              {topics.map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={tags.includes(t)}
                  onClick={() =>
                    sources.save({
                      ...settings,
                      topic_tags: tags.includes(t) ? tags.filter((v) => v !== t) : [...tags, t],
                    })
                  }
                >
                  {tags.includes(t) && <Check size={14} />}
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="source-row" ref={row} key={String(hidden)}>
          {list.map((c) => {
            const Icon = icons[c.id]
            const state = status(c.id)
            const custom = c.id === 'custom'
            const chosen = first && (first.connector_id === c.id || (!!first.custom && custom))
            const title = custom ? 'Paste article' : c.title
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
                      ? 'Paste Article URL / Custom Text'
                      : (first ? 'Use for first lesson · ' : 'Swap source · ') + title
                  }
                >
                  <span className="publisher-mark">{chosen ? <Check /> : <Icon />}</span>
                  <span>
                    <b>
                      {!custom && <span className="sr-only">{first ? 'Start with ' : 'Read from '}</span>}
                      {title}
                    </b>
                    <span>
                      {custom ? 'URL or custom text' : c.tags.map((t) => categories[t]).join(' · ')}
                    </span>
                  </span>
                </button>
                <div className="card-foot">
                  <span className="source-state">{state[0].toUpperCase() + state.slice(1)}</span>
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
  submit,
  close,
  busy,
  error,
}: {
  initial?: Override
  submit: Choose
  close: () => void
  busy: boolean
  error: string
}) {
  const [text, setText] = useState(initial?.custom?.text || '')
  const [url, setURL] = useState(initial?.custom?.url || '')
  const [mode, setMode] = useState(text ? 'text' : 'url')
  const raw = mode === 'text'
  return (
    <Modal title="Paste an article" caption="Single lesson" close={close}>
      <form
        className="flow"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          submit({ custom: raw ? { text: text.trim() } : { url: url.trim() } })
        }}
      >
        <div className="levels">
          <button disabled={busy} type="button" aria-pressed={!raw} onClick={() => setMode('url')}>
            Article URL
          </button>
          <button disabled={busy} type="button" aria-pressed={raw} onClick={() => setMode('text')}>
            Custom text
          </button>
        </div>
        {raw ? (
          <label>
            Article text
            <textarea
              autoFocus
              required
              disabled={busy}
              rows={7}
              value={text}
              maxLength={50000}
              minLength={20}
              placeholder="Paste at least 20 characters…"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        ) : (
          <label>
            Public article URL
            <input
              autoFocus
              disabled={busy}
              type="url"
              required
              pattern="https?://.+"
              maxLength={4096}
              placeholder="https://…"
              value={url}
              onChange={(e) => setURL(e.target.value)}
            />
          </label>
        )}
        <small>
          Use only text you can share. AI processes an excerpt, and the lesson can retain your link or part of
          the text. Leave out private details.
        </small>
        <ErrorLine error={error} />
        <button className="primary" disabled={busy || (raw ? text.trim().length < 20 : !url.trim())}>
          {busy ? (
            <>
              <LoaderCircle className="spinning" />
              Preparing lesson…
            </>
          ) : initial ? (
            'Use for first lesson'
          ) : (
            'Create lesson'
          )}
        </button>
      </form>
    </Modal>
  )
}

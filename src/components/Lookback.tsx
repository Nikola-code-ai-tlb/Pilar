import { useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronRight, Trash2, Search, Landmark } from 'lucide-react'
import { countLabel, dateLabel, type SaveWord } from '../library'
import type { Entry, Lesson, HistoryEntry } from '../model'
import { Modal, ErrorLine } from './Common'
import { useReadingDisplay } from './ReadingTools'

type LibraryProps = { language: string; lessons: Lesson[]; openLesson: (l: Lesson) => void }
export function Archive({
  language,
  lessons,
  completed,
  openLesson,
  column,
}: LibraryProps & { completed: HistoryEntry[]; column: () => void }) {
  const display = useReadingDisplay(language)
  return (
    <section className="collection">
      <div className="overline accent">{countLabel(completed.length, 'lesson')} completed</div>
      <h1>History</h1>
      <button className="mobile-only text-button" onClick={column}>
        <Landmark />
        My column
      </button>
      {lessons.map((l) => {
        const record = completed.find((h) => h.lesson_id === l.id)
        return (
          <button key={l.id} className="archive-item" onClick={() => openLesson(l)}>
            <span className="overline">Drum {l.day}</span>
            <span>
              <b {...display.target}>{display.text(l.title)}</b>
              <small dir="auto">
                {l.superseded ? 'Earlier version · ' : ''}
                {l.translation}
              </small>
            </span>
            <span>
              {record ? record.comprehension_score + ' / 3' : 'Read'}
              <small>{dateLabel(l.date)}</small>
            </span>
            <ChevronRight />
          </button>
        )
      })}
    </section>
  )
}
export function Dictionary({
  language,
  dictionary,
  lessons,
  saveWord,
  openLesson,
  read,
}: LibraryProps & { dictionary: Entry[]; saveWord: SaveWord; read: () => void }) {
  const display = useReadingDisplay(language)
  const [query, search] = useState('')
  const [status, filter] = useState('all')
  const [id, choose] = useState('')
  const [revealed, reveal] = useState(false)
  const [error, setError] = useState('')
  const [confirm, remove] = useState(false)
  const [saving, setSaving] = useState(false)
  const word = dictionary.find((e) => e.id === id)
  const source = lessons.find((l) => l.id === word?.lesson_id)
  const normalize = (s: string) => {
    const lower = s.toLocaleLowerCase(language)
    return language === 'zh' ? lower.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '') : lower
  }
  const term = normalize(query.trim())
  const list = dictionary.filter(
    (e) =>
      (status === 'all' || e.mastery_status === status) &&
      (!term ||
        normalize(
          [
            e.word_surface,
            e.lemma,
            display.text(e.word_surface),
            display.text(e.lemma),
            e.reading,
            e.contextual_translation,
            e.literal_translation,
          ].join(' '),
        ).includes(term)),
  )
  async function update(status?: Entry['mastery_status']) {
    if (!word || !source) return
    setSaving(true)
    try {
      await saveWord(word, source, status ? { ...word, mastery_status: status } : word, !status)
      choose('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="collection">
      <div className="overline accent">{countLabel(dictionary.length, 'saved word')}</div>
      <h1>Dictionary</h1>
      <div className="filters">
        <label>
          <Search />
          <input
            type="search"
            dir="auto"
            aria-label="Search words"
            value={query}
            placeholder="Search"
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label="Filter by mastery" value={status} onChange={(e) => filter(e.target.value)}>
          <option value="all">All words</option>
          <option value="new">New</option>
          <option value="learning">Learning</option>
          <option value="mastered">Mastered</option>
        </select>
      </div>
      {list.map((e) => (
        <button
          className="archive-item entry"
          key={e.id}
          onClick={() => {
            choose(e.id)
            remove(false)
            reveal(false)
            setError('')
          }}
        >
          <span>
            <b {...display.target}>{display.wordText(e)}</b>
            <small {...display.target}>{display.text(e.lemma)}</small>
          </span>
          <span dir="auto">{e.contextual_translation}</span>
          <span className="overline">{e.mastery_status}</span>
          <ChevronRight />
        </button>
      ))}
      {!list.length && (
        <div className="empty">
          {dictionary.length ? (
            'No words match these filters.'
          ) : (
            <>
              <p>Select any word in a lesson to save it here.</p>
              <button className="text-button" onClick={read}>
                <BookOpen />
                Read today’s lesson
              </button>
            </>
          )}
        </div>
      )}
      {word && source && (
        <Modal
          caption={'Drum ' + source.day + '  /  ' + word.mastery_status}
          title={revealed ? display.wordText(word) : 'Recall the word'}
          close={() => choose('')}
        >
          <div className="flow">
            <p className="quote" {...display.target}>
              {display.text(revealed ? word.source_sentence : word.cloze_sentence)}
            </p>
            {revealed ? (
              <>
                {display.hasReading(word) && display.wordText(word) !== word.reading && (
                  <p className="word-reading" dir="auto">
                    {word.reading}
                  </p>
                )}
                <p>
                  <strong dir="auto">{word.contextual_translation}</strong>
                  <br />
                  <bdi {...display.target}>{display.text(word.lemma)}</bdi> ·{' '}
                  <bdi>{word.literal_translation}</bdi>
                </p>
                <p dir="auto">{word.morphology_note}</p>
                <div className="row">
                  {(['new', 'learning', 'mastered'] as const).map((s) => (
                    <button
                      className="secondary capitalize"
                      key={s}
                      disabled={saving}
                      aria-pressed={s === word.mastery_status}
                      onClick={() => update(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button className="primary" onClick={() => reveal(true)}>
                Reveal word
              </button>
            )}
            <button className="text-button" onClick={() => openLesson(source)}>
              Open lesson · {word.connector_source}
              <ArrowUpRight />
            </button>
            <button
              className="text-button"
              disabled={saving}
              onClick={() => (confirm ? update() : remove(true))}
            >
              <Trash2 />
              {confirm ? 'Confirm removal' : 'Remove word'}
            </button>
            <ErrorLine error={error} />
          </div>
        </Modal>
      )}
    </section>
  )
}

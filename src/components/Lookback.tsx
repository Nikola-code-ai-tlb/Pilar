import { useSite } from '../site'
import { useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronRight, Trash2, Search, Landmark } from 'lucide-react'
import { countLabel, dateLabel, type SaveWord } from '../library'
import type { Entry, Lesson, HistoryEntry } from '../model'
import { Modal, ErrorLine } from './Common'
import { useReadingDisplay } from './ReadingTools'
import { NounIllustration } from './Artwork'

type LibraryProps = { language: string; lessons: Lesson[]; openLesson: (l: Lesson) => void }
export function Archive({
  language,
  lessons,
  completed,
  openLesson,
  column,
}: LibraryProps & { completed: HistoryEntry[]; column: () => void }) {
  const { t } = useSite()
  const display = useReadingDisplay(language)
  return (
    <section className="collection">
      <div className="overline accent">{countLabel(completed.length, 'lesson')} completed</div>
      <h1>{t('History')}</h1>
      <button className="mobile-only text-button" onClick={column}>
        <Landmark />
        {t('My column')}
      </button>
      {lessons.map((l) => {
        const record = completed.find((h) => h.lesson_id === l.id)
        return (
          <button key={l.id} className="archive-item" onClick={() => openLesson(l)}>
            <span className="overline">
              {t('Drum')} {l.day}
            </span>
            <span>
              <b {...display.target}>{display.text(l.title)}</b>
              <small dir="auto">
                {l.extra ? t('Extra lesson') + ' · ' : l.superseded ? t('Earlier version') + ' · ' : ''}
                {l.translation}
              </small>
            </span>
            <span>
              {record ? record.comprehension_score + ' / 3' : t('Read')}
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
  const { t } = useSite()
  const display = useReadingDisplay(language)
  const mastery = {
    new: t('New').toLowerCase(),
    learning: t('Learning').toLowerCase(),
    mastered: t('Mastered').toLowerCase(),
  }
  const [query, search] = useState('')
  const [status, filter] = useState('all')
  const [id, choose] = useState('')
  const [revealed, reveal] = useState(false)
  const [error, setError] = useState('')
  const [confirm, remove] = useState(false)
  const [saving, setSaving] = useState(false)
  const word = dictionary.find((e) => e.id === id)
  const source = lessons.find((l) => l.id === word?.lesson_id)
  // Glossary artwork lives with the lesson, including after a dictionary sync.
  const originals = new Map(lessons.map((lesson) => [lesson.id, lesson.words]))
  const picture = (entry: Entry) => {
    const original = originals
      .get(entry.lesson_id)
      ?.find(
        (w) =>
          w.word_surface === entry.word_surface &&
          w.source_sentence === entry.source_sentence &&
          w.cloze_sentence === entry.cloze_sentence,
      )
    return <NounIllustration word={original ?? entry} language={language} />
  }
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
      <h1>{t('Dictionary')}</h1>
      <div className="filters">
        <label>
          <Search />
          <input
            type="search"
            dir="auto"
            aria-label="Search words"
            value={query}
            placeholder={t('Search')}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label="Filter by mastery" value={status} onChange={(e) => filter(e.target.value)}>
          <option value="all">{t('All words')}</option>
          <option value="new">{t('New')}</option>
          <option value="learning">{t('Learning')}</option>
          <option value="mastered">{t('Mastered')}</option>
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
          <span className="entry-word">
            {picture(e)}
            <b {...display.target}>{display.wordText(e)}</b>
            <small {...display.target}>{display.text(e.lemma)}</small>
          </span>
          <span dir="auto">{e.contextual_translation}</span>
          <span className="overline">{mastery[e.mastery_status]}</span>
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
          caption={t('Drum') + ' ' + source.day + '  /  ' + mastery[word.mastery_status]}
          title={revealed ? display.wordText(word) : t('Recall the word')}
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
                  {picture(word)}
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
                      {mastery[s]}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button className="primary" onClick={() => reveal(true)}>
                {t('Reveal word')}
              </button>
            )}
            <button className="text-button" onClick={() => openLesson(source)}>
              {t('Open lesson')} · {word.connector_source}
              <ArrowUpRight />
            </button>
            <button
              className="text-button"
              disabled={saving}
              onClick={() => (confirm ? update() : remove(true))}
            >
              <Trash2 />
              {confirm ? t('Confirm removal') : t('Remove word')}
            </button>
            <ErrorLine error={error} />
          </div>
        </Modal>
      )}
    </section>
  )
}

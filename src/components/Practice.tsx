import { useState } from 'react'
import { Check, Play, Mic, RotateCcw } from 'lucide-react'
import type { HistoryEntry, Lesson } from '../model'
import type { Speech } from './useSpeech'
import type { ReadingDisplay } from './ReadingTools'
import { ErrorLine } from './Common'
import { Sponsor } from './Community'
export function Practice({
  lesson,
  completed,
  saveProgress,
  speech,
  display,
}: {
  lesson: Lesson
  completed?: HistoryEntry
  saveProgress: (h: HistoryEntry) => Promise<void>
  speech: Speech
  display: ReadingDisplay
}) {
  const [answers, answer] = useState<number[]>(completed?.answers || [-1, -1, -1])
  const [shadowed, setShadowed] = useState(!!completed?.shadowed)
  const [writing, write] = useState(completed?.writing || '')
  const [done, finish] = useState(!!completed)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const score = lesson.questions.filter((q, i) => answers[i] === q.answer).length
  const ready = answers.every((a) => a >= 0)
  async function submit() {
    setBusy(true)
    try {
      await saveProgress({
        lesson_id: lesson.id,
        comprehension_score: score,
        answers,
        missed_grammar: lesson.questions.filter((q, i) => answers[i] !== q.answer).map((q) => q.concept),
        shadowed,
        writing: writing.trim(),
        completed_at: new Date().toISOString(),
      })
      finish(true)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="practice flow">
      <div className="flex items-center justify-between gap-4">
        <h2>Comprehension</h2>
        <span className="overline">{ready ? score + ' / 3 correct' : '3 questions'}</span>
      </div>
      {lesson.questions.map((q, i) => (
        <fieldset key={i}>
          <legend {...display.target}>
            {i + 1}. {display.text(q.question)}
          </legend>
          {q.options.map((o, j) => (
            <button
              key={j}
              className="option"
              data-picked={answers[i] === j}
              data-correct={answers[i] !== -1 && j === q.answer}
              disabled={answers[i] !== -1}
              onClick={() => answer(answers.map((a, n) => (n === i ? j : a)))}
            >
              <span>{'ABCDEF'[j]}</span>
              <bdi>{display.text(o)}</bdi>
              {answers[i] !== -1 && j === q.answer && <Check />}
            </button>
          ))}
          {answers[i] !== -1 && (
            <p role="status">
              <b>{q.answer === answers[i] ? 'Correct. ' : 'Try to remember. '}</b>
              <bdi>{q.explanation}</bdi>
            </p>
          )}
        </fieldset>
      ))}
      <section className="flow">
        <h2>Parrot back</h2>
        <p>Listen slowly, repeat aloud, then try at native speed.</p>
        <blockquote {...display.target}>{display.text(lesson.shadow)}</blockquote>
        <div className="row">
          {(['slow', 'native'] as const).map((rate) => (
            <button
              className="secondary"
              key={rate}
              onClick={() => speech.shadow(rate)}
              disabled={!speech.ready}
            >
              <Play size={16} />
              {rate === 'slow' ? '0.75×' : '1.0×'}
            </button>
          ))}
        </div>
        <button
          className="text-button"
          disabled={done}
          aria-pressed={shadowed}
          onClick={() => setShadowed(!shadowed)}
        >
          {shadowed ? <Check /> : <Mic />}I repeated this sentence
        </button>
      </section>
      <section className="flow">
        <h2>Micro-writing</h2>
        <label htmlFor="writing" dir="auto">
          {lesson.prompt}
        </label>
        <textarea
          {...display.target}
          id="writing"
          readOnly={done}
          maxLength={1000}
          value={writing}
          onChange={(e) => write(e.target.value)}
          placeholder="Write one or two sentences…"
          rows={3}
        />
      </section>
      <ErrorLine error={error} />
      {done ? (
        <>
          <p className="row accent" role="status">
            <Check />
            Drum {lesson.day} complete · {score} / 3 correct
          </p>
          <button
            className="text-button"
            onClick={() => {
              answer([-1, -1, -1])
              finish(false)
              setShadowed(false)
            }}
          >
            <RotateCcw />
            Practice again
          </button>
          <Sponsor />
        </>
      ) : (
        <>
          {!ready && <small>Answer all three questions to finish.</small>}
          <button className="primary" disabled={!ready || busy} onClick={submit}>
            Complete lesson <Check />
          </button>
        </>
      )}
    </div>
  )
}

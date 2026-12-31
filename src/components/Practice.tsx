import { useSite } from '../site'
import { useState } from 'react'
import { Check, Play, Mic, RotateCcw } from 'lucide-react'
import type { HistoryEntry, Lesson, PracticeReview, Track } from '../model'
import { localGeneration } from '../library'
import { launch } from '../launch'
import type { Speech } from './useSpeech'
import type { ReadingDisplay } from './ReadingTools'
import { ErrorLine } from './Common'
import { Sponsor } from './Community'
import '../styles/practice.css'

// Keep the lesson's original option indices for saved answers and grading. If
// all three keys coincide, spread them across A, B and C in a stable order.
function optionOrder({ id, questions }: Lesson) {
  const rotate =
    questions.length === 3 &&
    questions.every((q) => q.options.length === 3 && q.answer === questions[0].answer)
  const seed = Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return questions.map((q, i) => {
    const offset = rotate ? seed + i * (seed % 2 ? 1 : 2) : 0
    return q.options.map((_, slot) => (slot + offset) % q.options.length)
  })
}

function Feedback({
  review,
  score,
  display,
  language,
}: {
  review: Exclude<PracticeReview, { issue: string }>
  score: number
  display: ReadingDisplay
  language: string
}) {
  const { reading, writing } = review
  const { t } = useSite()
  return (
    <section className="practice-review" aria-label={t('AI feedback')}>
      <h2>{t('AI feedback')}</h2>
      <h3>
        {t('Reading')} · {score} / 3
      </h3>
      <p lang={language} dir="auto">
        {reading}
      </p>
      {writing ? (
        <>
          <h3>
            {t('Writing')} · {writing.task + writing.clarity + writing.grammar} / 6
          </h3>
          <ul>
            <li>
              {t('Task')} {writing.task} / 2
            </li>
            <li>
              {t('Clarity')} {writing.clarity} / 2
            </li>
            <li>
              {t('Grammar')} {writing.grammar} / 2
            </li>
          </ul>
          <p lang={language} dir="auto">
            {writing.feedback}
          </p>
          <h3>{t('One way to say it')}</h3>
          <blockquote {...display.target}>{display.text(writing.revision)}</blockquote>
        </>
      ) : (
        <h3>{t('Writing skipped')}</h3>
      )}
      <small>{t('AI feedback can contain mistakes.')}</small>
    </section>
  )
}

export function Practice({
  user,
  track,
  lesson,
  completed,
  saveProgress,
  speech,
  display,
}: {
  user?: string
  track: Track
  lesson: Lesson
  completed?: HistoryEntry
  saveProgress: (h: HistoryEntry, review?: boolean) => Promise<void>
  speech: Speech
  display: ReadingDisplay
}) {
  const { t } = useSite()
  const [answers, answer] = useState<number[]>(completed?.answers || [-1, -1, -1])
  const [shadowed, setShadowed] = useState(!!completed?.shadowed)
  const [writing, write] = useState(completed?.writing || '')
  const [done, finish] = useState(!!completed)
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState(!!user)
  const [error, setError] = useState('')
  const available = !!user || (!launch.connected && localGeneration())
  const feedback = completed?.review
  const score = lesson.questions.filter((q, i) => answers[i] === q.answer).length
  const order = optionOrder(lesson)
  const ready = answers.every((a) => a >= 0)
  async function submit(requestReview: boolean) {
    setBusy(true)
    setError('')
    try {
      await saveProgress(
        {
          lesson_id: lesson.id,
          comprehension_score: score,
          answers,
          missed_grammar: lesson.questions.filter((q, i) => answers[i] !== q.answer).map((q) => q.concept),
          shadowed,
          writing: writing.trim(),
          completed_at: new Date().toISOString(),
        },
        requestReview,
      )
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
        <h2>{t('Comprehension')}</h2>
        <span className="overline">{ready ? t('{n} / 3 correct', score) : t('3 questions')}</span>
      </div>
      {lesson.questions.map((q, i) => (
        <fieldset key={i}>
          <legend {...display.target}>
            {i + 1}. {display.text(q.question)}
          </legend>
          {order[i].map((j, slot) => (
            <button
              key={j}
              className="option"
              data-picked={answers[i] === j}
              data-correct={answers[i] !== -1 && j === q.answer}
              disabled={answers[i] !== -1}
              onClick={() => answer(answers.map((a, n) => (n === i ? j : a)))}
            >
              <span>{'ABCDEF'[slot]}</span>
              <bdi>{display.text(q.options[j])}</bdi>
              {answers[i] !== -1 && j === q.answer && <Check />}
            </button>
          ))}
          {answers[i] !== -1 && (
            <p role="status">
              <b>{t(q.answer === answers[i] ? 'Correct.' : 'Try to remember.')}</b> <bdi>{q.explanation}</bdi>
            </p>
          )}
        </fieldset>
      ))}
      <section className="flow">
        <h2>{t('Parrot back')}</h2>
        <p>{t('Listen slowly, repeat aloud, then try at native speed.')}</p>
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
          disabled={done || busy}
          aria-pressed={shadowed}
          onClick={() => setShadowed(!shadowed)}
        >
          {shadowed ? <Check /> : <Mic />}
          {t('I repeated this sentence')}
        </button>
      </section>
      <section className="flow">
        <h2>{t('Micro-writing')}</h2>
        <label htmlFor="writing" dir="auto">
          {lesson.prompt}
        </label>
        <textarea
          {...display.target}
          id="writing"
          readOnly={done || busy}
          maxLength={1000}
          value={writing}
          onChange={(e) => write(e.target.value)}
          placeholder={t('Write one or two sentences…')}
          rows={3}
        />
        {!done && <small>{t('Optional · Leave this blank for a reading score only.')}</small>}
      </section>
      <ErrorLine error={error} />
      {busy && (
        <span className="accent" role="status">
          {t(
            review || done
              ? writing.trim()
                ? 'Reviewing your reading and writing…'
                : 'Reviewing your reading…'
              : 'Saving your practice…',
          )}
        </span>
      )}
      {done ? (
        <>
          <p className="row accent" role="status">
            <Check />
            {lesson.extra ? t('Extra lesson complete') : t('Drum {n} complete', lesson.day)} ·{' '}
            {t('{n} / 3 correct', score)}
          </p>
          {feedback &&
            ('issue' in feedback ? (
              <div className="practice-notice">
                <p role="status">
                  {t(
                    feedback.issue === 'limit'
                      ? 'You’ve used today’s 20 AI reviews. Try again after 00:00 UTC.'
                      : 'AI feedback is unavailable. Your quiz score and response are saved.',
                  )}
                </p>
                {available && (
                  <button className="text-button" disabled={busy} onClick={() => submit(true)}>
                    {t('Retry AI review')}
                  </button>
                )}
              </div>
            ) : (
              <Feedback review={feedback} score={score} display={display} language={track.known_langs[0]} />
            ))}
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              answer([-1, -1, -1])
              finish(false)
              setError('')
              setShadowed(false)
            }}
          >
            <RotateCcw />
            {t('Practice again')}
          </button>
          <Sponsor language={track.target_lang} display={display} />
        </>
      ) : (
        <>
          {available ? (
            <div className="review-choice">
              <label>
                <input
                  type="checkbox"
                  checked={review}
                  aria-describedby="review-details"
                  disabled={busy}
                  onChange={(event) => setReview(event.target.checked)}
                />
                {t('Grade my reading and writing with AI')}
              </label>
              <small id="review-details">
                {t(
                  user
                    ? 'Cloudflare Workers AI reviews the passage, answers and any writing you submit. Leave out personal details. Up to 20 reviews per UTC day.'
                    : 'Uses Ollama with gemma4:e4b on this computer. Your answers stay on this device.',
                )}
              </small>
            </div>
          ) : (
            launch.connected && (
              <small>{t('Sign in for AI feedback on reading and writing in your own lessons.')}</small>
            )
          )}
          {!ready && <small>{t('Answer all three questions to finish.')}</small>}
          <button className="primary" disabled={!ready || busy} onClick={() => submit(review)}>
            {t('Complete lesson')} <Check />
          </button>
        </>
      )}
    </div>
  )
}

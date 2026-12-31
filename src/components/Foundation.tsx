import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowLeft } from 'lucide-react'
import { countLabel, defaults, topics, type Override } from '../library'
import { isAvailable, languages, profiles, sampleLanguages, variantFor } from '../languages'
import { levels, orderFor, type Track } from '../model'
import { launch } from '../launch'
import { CustomSource, SourceShelf, useSources } from './Sources'
import { Modal, ErrorLine } from './Common'

function languageOption(code: string) {
  const { name, status } = profiles[code]
  return (
    <option key={code} value={code} disabled={!isAvailable(code)}>
      {name}
      {status === 'beta' ? ' · Beta' : status === 'coming-soon' ? ' · Coming soon' : ''}
    </option>
  )
}

export function Foundation({
  online,
  initialLanguage,
  save,
  close,
}: {
  online: boolean
  initialLanguage?: string
  save: (track: Track, choice: Override) => Promise<void>
  close: () => void
}) {
  const [track, update] = useState<Track>({
    ...defaults,
    ...(initialLanguage && initialLanguage !== defaults.target_lang
      ? {
          target_lang: initialLanguage,
          baseline_cefr: 'A1' as const,
          goal_spec: 'Read history articles in ' + languages[initialLanguage] + ' without a translation',
        }
      : {}),
    id: crypto.randomUUID(),
    source_preferences: {},
    topic_tags: [],
  })
  const [choice, select] = useState<Override>({})
  const [paste, toggle] = useState(false)
  const sources = useSources(track, (settings) => {
    const id = choice.custom ? 'custom' : choice.connector_id
    if (id && settings.source_preferences[id] === 'hidden') select({})
    patch(settings)
  })
  const [step, next] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const panel = form.current?.closest('[role="dialog"]')
    if (!panel) return
    panel.scrollTop = 0
    panel.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [step])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const codes = Object.keys(languages)
  const profile = profiles[track.target_lang]
  const variant = variantFor(track.target_lang, track.language_variant)
  const zones = Array.from(
    new Set([defaults.cron_schedule.timezone, 'UTC', ...Intl.supportedValuesOf('timeZone')]),
  )
  function patch(fields: Partial<Track>) {
    update((t) => ({ ...t, ...fields }))
  }
  function schedule(input: Partial<Track['cron_schedule']>) {
    patch({ cron_schedule: { ...track.cron_schedule, ...input } })
  }
  return (
    <Modal
      title={['Lay the foundation', 'Choose your path', 'Set your schedule'][step]}
      caption={'New track   /   0' + (step + 1) + ' of 03'}
      close={close}
    >
      <form
        ref={form}
        className="flow"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!track.known_langs.length) return
          if (step < 2) {
            next(step + 1)
            return
          }
          setBusy(true)
          try {
            await save(variant ? { ...track, language_variant: variant.id } : track, choice)
          } catch (err) {
            setError((err as Error).message)
            setBusy(false)
          }
        }}
      >
        {step === 0 && (
          <>
            <div>
              <div className={variant ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : ''}>
                <label>
                  Target language
                  <select
                    aria-describedby="language-focus"
                    value={track.target_lang}
                    onChange={(e) => {
                      const code = e.target.value
                      patch({
                        target_lang: code,
                        language_variant: undefined,
                        known_langs: track.known_langs.filter((c) => c !== code),
                        goal_spec: 'Read history articles in ' + languages[code] + ' without a translation',
                      })
                    }}
                  >
                    {(online ? codes : sampleLanguages).map(languageOption)}
                  </select>
                </label>
                {variant && (
                  <label>
                    Language variety
                    <select value={variant.id} onChange={(e) => patch({ language_variant: e.target.value })}>
                      {profile.variants?.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <small id="language-focus" aria-live="polite">
                <bdi lang={track.target_lang}>{profile.nativeName}</bdi> · {profile.focus}
              </small>
            </div>
            <fieldset>
              <legend>Current level</legend>
              <div className="levels">
                {levels.map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={track.baseline_cefr === l}
                    onClick={() => patch({ baseline_cefr: l, architectural_order: orderFor(l) })}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <small className="capitalize">{track.architectural_order} order</small>
            </fieldset>
            <fieldset>
              <legend>Languages you know</legend>
              <div className="chips">
                {track.known_langs.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patch({ known_langs: track.known_langs.filter((v) => v !== c) })}
                  >
                    {languages[c]} ×
                  </button>
                ))}
              </div>
              <select
                aria-label="Add a known language"
                value=""
                disabled={online && track.known_langs.length >= 3}
                onChange={(e) => patch({ known_langs: [...track.known_langs, e.target.value] })}
              >
                <option value="" disabled>
                  Add a language
                </option>
                {codes
                  .filter((c) => c !== track.target_lang && !track.known_langs.includes(c))
                  .map(languageOption)}
              </select>
              <small>List your strongest language first.{online && ' Choose up to three.'}</small>
            </fieldset>
            {!online && (
              <small>
                Local preview includes {sampleLanguages.length} sample languages. Other varieties and fresh
                articles use the local language model. Daily delivery requires a connected account.
              </small>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <label>
              Learning path
              <select value={track.path_topic} onChange={(e) => patch({ path_topic: e.target.value })}>
                {topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              What will you be able to do?
              <textarea
                required
                rows={3}
                maxLength={500}
                value={track.goal_spec}
                onChange={(e) => patch({ goal_spec: e.target.value })}
              />
            </label>
            <label>
              Goal horizon in days
              <input
                type="number"
                required
                min="1"
                max="3650"
                value={track.total_goal_days || ''}
                onChange={(e) => patch({ total_goal_days: Number(e.target.value) })}
              />
            </label>
            <div>
              <SourceShelf
                sources={sources}
                first={choice}
                choose={(c) =>
                  c.connector_id === 'custom'
                    ? toggle(true)
                    : select(choice.connector_id === c.connector_id ? {} : c)
                }
              />
              <small>
                Pick a source for your first lesson or let Pilar choose. Thumbs set your preferences for
                future lessons.
              </small>
              {(choice.custom || choice.connector_id) && (
                <button type="button" className="text-button" onClick={() => select({})}>
                  Clear first lesson choice
                </button>
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="row">
              <label>
                Daily delivery
                <input
                  required
                  type="time"
                  value={track.cron_schedule.time}
                  onChange={(e) => schedule({ time: e.target.value })}
                />
              </label>
              <label>
                Minutes per day
                <input
                  type="number"
                  min="1"
                  max="120"
                  required
                  value={track.cron_schedule.minutes || ''}
                  onChange={(e) => schedule({ minutes: Number(e.target.value) })}
                />
              </label>
            </div>
            <label>
              Time zone
              <select
                value={track.cron_schedule.timezone}
                onChange={(e) => schedule({ timezone: e.target.value })}
              >
                {zones.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
            </label>
            <p className="summary">
              {languages[track.target_lang]}
              {variant && ' · ' + variant.label} · {track.baseline_cefr} ·{' '}
              {countLabel(track.total_goal_days, 'day')}
              <br />
              {track.path_topic}
              <br />
              {track.goal_spec}
            </p>
            {online ? (
              <small>
                {track.total_goal_days > 1
                  ? 'Daily lessons appear in Pilar. Pause anytime in Track details. You can have two active schedules.'
                  : 'This track has one lesson and no daily delivery.'}{' '}
                {launch.billing
                  ? 'You can request 5 starts or swaps a day on Free and 10 on Pilar Plus.'
                  : 'You can request 5 starts or swaps a day.'}{' '}
                Limits reset at midnight UTC. Failed attempts count. Requests depend on daily availability.
              </small>
            ) : (
              <small>Saved in this browser. A new reading may take several minutes to prepare.</small>
            )}
          </>
        )}
        <ErrorLine error={error} />
        <div className="row">
          {step > 0 && (
            <button className="secondary" type="button" disabled={busy} onClick={() => next(step - 1)}>
              <ArrowLeft />
              Back
            </button>
          )}
          <button
            className="primary"
            type="submit"
            disabled={!track.known_langs.length || busy || !track.goal_spec.trim()}
          >
            {busy ? 'Preparing lesson…' : step === 2 ? 'Start Drum 1' : 'Continue'}
            <ArrowRight />
          </button>
        </div>
      </form>
      {sources.toast}
      {paste && (
        <CustomSource
          busy={false}
          error=""
          initial={choice}
          submit={(c) => {
            select(c)
            toggle(false)
          }}
          close={() => toggle(false)}
        />
      )}
    </Modal>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowLeft } from 'lucide-react'
import { countLabel, defaults, type Override } from '../library'
import { isAvailable, languages, profiles, sampleLanguages, variantFor } from '../languages'
import { levels, orderFor, topicGroups, topics, type Topic, type Track } from '../model'
import { useSite } from '../site'
import { sourceMessages } from '../content/sourceUi'
import { launch } from '../launch'
import { CustomSource, SourceShelf, useSources } from './Sources'
import { Modal, ErrorLine } from './Common'

export function Foundation({
  online,
  notice,
  initialLanguage,
  save,
  close,
}: {
  online: boolean
  notice?: React.ReactNode
  initialLanguage?: string
  save: (track: Track, choice: Override) => Promise<void>
  close: () => void
}) {
  const { t, languageName, locale } = useSite()
  const nameFor = (code: string) => (locale === 'en' ? languages[code] : languageName(code))
  function profileLabel(label: string) {
    return Object.hasOwn(sourceMessages, label) ? t(label as keyof typeof sourceMessages) : label
  }
  function varietyName({ id, label }: { id: string; label: string }) {
    const region = id.split('-')[1]
    if (
      locale === 'en' ||
      label === 'Québec' ||
      Object.hasOwn(sourceMessages, label) ||
      !/^[A-Z]{2}$/.test(region)
    )
      return profileLabel(label)
    return new Intl.DisplayNames([locale], { type: 'region' }).of(region) || label
  }
  function languageOption(code: string) {
    const { status } = profiles[code]
    return (
      <option key={code} value={code} disabled={!isAvailable(code)}>
        {nameFor(code)}
        {status === 'beta' ? ' · ' + t('Beta') : status === 'coming-soon' ? ' · ' + t('Coming soon') : ''}
      </option>
    )
  }
  function readingGoal(topic: string, language: string) {
    const current = topics.find((value) => value === topic) || topics[0]
    return t('Read without translation · {topic} · {language}')
      .replace('{topic}', t(current))
      .replace('{language}', languageName(language))
  }
  const [track, update] = useState<Track>({
    ...defaults,
    goal_spec: readingGoal(defaults.path_topic, initialLanguage || defaults.target_lang),
    ...(initialLanguage && initialLanguage !== defaults.target_lang
      ? {
          target_lang: initialLanguage,
          baseline_cefr: 'A1' as const,
        }
      : {}),
    id: crypto.randomUUID(),
    source_preferences: {},
    topic_tags: [],
  })
  const [choice, select] = useState<Override>({})
  const [editedGoal, setEditedGoal] = useState(false)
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
      title={t(step === 0 ? 'Lay the foundation' : step === 1 ? 'Choose your path' : 'Set your schedule')}
      caption={t('New track') + '   /   0' + (step + 1) + ' ' + t('of 03')}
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
                  {t('Target language')}
                  <select
                    aria-describedby="language-focus"
                    value={track.target_lang}
                    onChange={(e) => {
                      const code = e.target.value
                      patch({
                        target_lang: code,
                        language_variant: undefined,
                        known_langs: track.known_langs.filter((c) => c !== code),
                        ...(!editedGoal && { goal_spec: readingGoal(track.path_topic, code) }),
                      })
                    }}
                  >
                    {(online ? codes : sampleLanguages).map(languageOption)}
                  </select>
                </label>
                {variant && (
                  <label>
                    {t('Language variety')}
                    <select value={variant.id} onChange={(e) => patch({ language_variant: e.target.value })}>
                      {profile.variants?.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {varietyName({ id, label })}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <small id="language-focus" aria-live="polite">
                <bdi lang={track.target_lang}>{profile.nativeName}</bdi> · {profileLabel(profile.focus)}
              </small>
            </div>
            <fieldset>
              <legend>{t('Current level')}</legend>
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
              <small className="capitalize">{t(`${track.architectural_order} order`)}</small>
            </fieldset>
            <fieldset>
              <legend>{t('Languages you know')}</legend>
              <div className="chips">
                {track.known_langs.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => patch({ known_langs: track.known_langs.filter((v) => v !== c) })}
                  >
                    {nameFor(c)} ×
                  </button>
                ))}
              </div>
              <select
                aria-label={t('Add a known language')}
                value=""
                disabled={online && track.known_langs.length >= 3}
                onChange={(e) => patch({ known_langs: [...track.known_langs, e.target.value] })}
              >
                <option value="" disabled>
                  {t('Add a language')}
                </option>
                {codes
                  .filter((c) => c !== track.target_lang && !track.known_langs.includes(c))
                  .map(languageOption)}
              </select>
              <small>
                {t('List your strongest language first.')}
                {online && ' ' + t('Choose up to three.')}
              </small>
            </fieldset>
            {!online && (
              <small>
                {t(
                  'Local preview includes {n} sample languages. Other varieties and fresh articles use the local language model. Daily delivery requires a connected account.',
                  sampleLanguages.length,
                )}
              </small>
            )}
          </>
        )}
        {step === 1 && (
          <>
            <label>
              {t('Learning path')}
              <select
                value={track.path_topic}
                onChange={(e) => {
                  const path = e.target.value as Topic
                  const tags = track.topic_tags
                  patch({
                    path_topic: path,
                    ...(!editedGoal && { goal_spec: readingGoal(path, track.target_lang) }),
                    ...((!tags?.length || (tags.length === 1 && tags[0] === track.path_topic)) && {
                      topic_tags: [path],
                    }),
                  })
                }}
              >
                {Object.entries(topicGroups).map(([label, group]) => (
                  <optgroup key={label} label={t(label as keyof typeof topicGroups)}>
                    {group.map((topic) => (
                      <option key={topic} value={topic}>
                        {t(topic)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div>
              <label>
                {t('What will you be able to do?')}
                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  aria-describedby="goal-help"
                  value={track.goal_spec}
                  onChange={(e) => {
                    setEditedGoal(true)
                    patch({ goal_spec: e.target.value })
                  }}
                />
              </label>
              <small id="goal-help">
                {t(
                  'Describe a skill, like “Read a B1 match report and explain who won.” This guides difficulty. Choose topics below.',
                )}{' '}
                {track.goal_spec.length} / 500 {t('characters')}.
              </small>
            </div>
            <label>
              {t('Goal horizon in days')}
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
                {t(
                  'Pick a source for your first lesson or let Pilar choose. Thumbs set your preferences for future lessons.',
                )}
              </small>
              {(choice.custom || choice.connector_id) && (
                <button type="button" className="text-button" onClick={() => select({})}>
                  {t('Clear first lesson choice')}
                </button>
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="row">
              <label>
                {t('Daily delivery')}
                <input
                  required
                  type="time"
                  value={track.cron_schedule.time}
                  onChange={(e) => schedule({ time: e.target.value })}
                />
              </label>
              <label>
                {t('Minutes per day')}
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
              {t('Time zone')}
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
              {nameFor(track.target_lang)}
              {variant && ' · ' + varietyName(variant)} · {track.baseline_cefr} ·{' '}
              {locale === 'en'
                ? countLabel(track.total_goal_days, 'day')
                : new Intl.NumberFormat(locale, { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(
                    track.total_goal_days,
                  )}
              <br />
              {profileLabel(track.path_topic)}
              <br />
              {track.goal_spec}
            </p>
            {online ? (
              <small>
                {t(
                  track.total_goal_days > 1
                    ? 'Daily lessons appear in Pilar. Pause anytime in Track details. You can have two active schedules.'
                    : 'This track has one lesson and no daily delivery.',
                )}{' '}
                {t(
                  launch.billing
                    ? 'You can request 5 starts, swaps or extra lessons a day on Free and 10 on Pilar Plus.'
                    : 'You can request 5 starts, swaps or extra lessons a day.',
                )}{' '}
                {t(
                  'Limits reset at midnight UTC. Failed attempts count. Requests depend on daily availability.',
                )}
              </small>
            ) : (
              <small>{t('Saved in this browser. A new reading may take several minutes to prepare.')}</small>
            )}
          </>
        )}
        {step === 2 && notice}
        <ErrorLine error={error} />
        <div className="row">
          {step > 0 && (
            <button className="secondary" type="button" disabled={busy} onClick={() => next(step - 1)}>
              <ArrowLeft />
              {t('Back')}
            </button>
          )}
          <button
            className="primary"
            type="submit"
            disabled={!track.known_langs.length || busy || !track.goal_spec.trim()}
          >
            {t(busy ? 'Preparing lesson…' : step === 2 ? 'Start Drum 1' : 'Continue')}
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

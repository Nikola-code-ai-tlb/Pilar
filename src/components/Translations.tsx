import { useState, type ReactNode } from 'react'
import { useSite } from '../site'
import { isAvailable, profiles } from '../languages'
import { readSetting, saveSetting } from '../storage'
import { sentences } from '../text'
import { needsTranslation, translatedText } from '../translationQuality'
import type { Lesson, Track } from '../model'

export function useTranslations(
  lesson: Lesson,
  track: Track,
  add?: (id: string, code: string) => Promise<void>,
) {
  const primary = track.known_langs[0]
  const locales = [
    ...new Set([
      ...track.known_langs,
      ...Object.keys(lesson.sentence_translations ?? {}),
      ...Object.keys(lesson.word_translations ?? {}),
    ]),
  ]
  const key = 'pilar.compare.' + track.id
  const [selected, select] = useState(() => readSetting(key))
  const [busy, setBusy] = useState(false)
  const [error, report] = useState('')
  const language =
    selected && ((selected === 'all' && locales.length > 1) || locales.includes(selected))
      ? selected
      : primary
  const options = add
    ? Object.keys(profiles).filter(
        (code) => isAvailable(code) && !locales.includes(code) && code !== track.target_lang,
      )
    : []
  const shown = language === 'all' ? locales : [language]
  const repairs = add
    ? shown.filter(
        (code) => code !== primary && isAvailable(code) && needsTranslation(lesson, track.target_lang, code),
      )
    : []
  function change(code: string) {
    select(code)
    saveSetting(key, code)
  }
  return {
    language,
    locales,
    primary,
    busy,
    error,
    options,
    change,
    shown,
    repairs,
    target: track.target_lang,
    async request(code: string) {
      if (!add || busy) return
      report('')
      setBusy(true)
      try {
        await add(lesson.id, code)
        change(code)
      } catch (e) {
        report((e as Error).message)
      } finally {
        setBusy(false)
      }
    },
  }
}
type Comparison = ReturnType<typeof useTranslations>

export function TranslationPicker({
  comparison,
  lookup = false,
}: {
  comparison: Comparison
  lookup?: boolean
}) {
  const { t, languageName } = useSite()
  const { locales, language, change, options, request, busy, error } = comparison
  const [toAdd, choose] = useState('')
  if (locales.length < 2 && lookup) return null
  const picker = (
    <select
      aria-label={t(lookup ? 'Translation language' : 'Article language')}
      className="lookup-language"
      value={language}
      onChange={(e) => change(e.target.value)}
    >
      {locales.map((code) => (
        <option key={code} value={code}>
          {languageName(code)}
        </option>
      ))}
      {locales.length > 1 && <option value="all">{t('Compare all')}</option>}
    </select>
  )
  return lookup ? (
    picker
  ) : (
    <div className="article-language">
      <label>
        {t('Article translation')} {locales.length === 1 ? <b>{languageName(language)}</b> : picker}
      </label>
      {comparison.repairs.map((code) => (
        <button key={code} className="text-button" disabled={busy} onClick={() => request(code)}>
          {busy ? t('Translating…') : t('Repair translation')} · {languageName(code)}
        </button>
      ))}
      {options.length > 0 ? (
        <>
          <select
            aria-label={t('Add a translation')}
            className="lookup-language"
            disabled={busy}
            value={toAdd}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">{t('Add a translation')}</option>
            {options.map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
          {toAdd && (
            <button
              className="text-button"
              disabled={busy}
              onClick={async () => {
                await request(toAdd)
                choose('')
              }}
            >
              {busy ? t('Translating…') : t('Translate lesson')}
            </button>
          )}
        </>
      ) : (
        locales.length === 1 && <small>Choose more languages in New track to compare translations.</small>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}

function LanguageLabel({ code }: { code: string }) {
  const { languageName } = useSite()
  return <span className="translation-label">{languageName(code)}</span>
}

export function ParagraphTranslations({
  comparison,
  lesson,
  paragraph,
}: {
  comparison: Comparison
  lesson: Lesson
  paragraph: Lesson['paragraphs'][number]
}) {
  const { t } = useSite()
  const lines = sentences(paragraph.text)
  return (
    <div className={comparison.shown.length > 1 ? 'comparison-grid' : undefined}>
      {comparison.shown.map((code) => {
        const translated = lines.map((line) =>
          translatedText(line, lesson.sentence_translations?.[code]?.[line], comparison.target, code),
        )
        const primaryText =
          code === comparison.primary &&
          translatedText(paragraph.text, paragraph.translation, comparison.target, code)
        const text = primaryText
          ? primaryText
          : translated.every(Boolean) &&
            translated.join(profiles[code]?.segmentation === 'dictionary' ? '' : ' ')
        return (
          <div className="translation" key={code}>
            {comparison.shown.length > 1 && <LanguageLabel code={code} />}
            {text ? (
              <div lang={code} dir="auto">
                {text}
              </div>
            ) : (
              <small>{t('Translation unavailable for this paragraph.')}</small>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function WordTranslations({
  comparison,
  lesson,
  index,
  original,
}: {
  comparison: Comparison
  lesson: Lesson
  index: number
  original: ReactNode
}) {
  const { t } = useSite()
  const word = lesson.words[index]
  const sample = lesson.paragraphs.find((p) => p.text.includes(word.source_sentence))
  const aligned = sample && sentences(sample.text)
  const equivalents = sample && sentences(sample.translation)
  const legacy =
    aligned && equivalents && aligned.length === equivalents.length
      ? equivalents[aligned.indexOf(word.source_sentence)]
      : undefined
  const values = comparison.shown.map((code) => ({
    code,
    meaning:
      lesson.word_translations?.[code]?.[index] ||
      (code === comparison.primary ? word.contextual_translation : undefined),
    sentence: translatedText(
      word.source_sentence,
      lesson.sentence_translations?.[code]?.[word.source_sentence] ||
        (code === comparison.primary ? legacy : undefined),
      comparison.target,
      code,
    ),
  }))
  return (
    <>
      <TranslationPicker comparison={comparison} lookup />
      {values.map(({ code, meaning }) => (
        <div key={code} className="context">
          {values.length > 1 && <LanguageLabel code={code} />}
          {meaning ? <bdi lang={code}>{meaning}</bdi> : <small>{t('Meaning unavailable')}</small>}
        </div>
      ))}
      {values.some((v) => v.sentence) && (
        <div className="sentence-meaning">
          <b>{t('In this sentence')}</b>
          {original}
          {values.map(
            ({ code, sentence }) =>
              sentence && (
                <p key={code}>
                  {values.length > 1 && <LanguageLabel code={code} />}
                  <bdi lang={code}>{sentence}</bdi>
                </p>
              ),
          )}
        </div>
      )}
    </>
  )
}

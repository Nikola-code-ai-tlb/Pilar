import { useEffect, useState } from 'react'
import { useSite } from '../site'
import { profiles } from '../languages'
import type { Word } from '../model'
import { displayText, loadTraditional } from '../reading'
import { readSetting, saveSetting } from '../storage'
import { Toggle } from './Common'
import '../styles/reading-tools.css'

const guideNames = {
  stress: 'Stress marks',
  vowels: 'Vowel marks',
  furigana: 'Furigana',
  pinyin: 'Pinyin',
} as const

const scriptTags: Record<string, string> = {
  traditional: 'zh-Hant',
  simplified: 'zh-Hans',
  latin: 'sr-Latn',
  cyrillic: 'sr-Cyrl',
}

export function useReadingDisplay(language: string) {
  const { direction, reading, scripts } = profiles[language] ?? {}
  const scriptKey = 'pilar.script.' + language
  const readingKey = 'pilar.reading.' + language
  const initial = scripts?.[0]?.id
  const [selected, select] = useState(() => {
    const stored = readSetting(scriptKey)
    return scripts?.find((s) => s.id === stored)?.id ?? initial
  })
  const [guides, toggle] = useState(() => readSetting(readingKey) === 'true')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const pending = selected === 'traditional' && !ready

  // Fetch the conversion dictionary only for readers using Traditional Chinese.
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    loadTraditional().then(
      () => {
        if (!cancelled) setReady(true)
      },
      () => {
        if (cancelled) return
        select(initial)
        setError(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [pending, initial])

  const script = pending ? initial : selected
  const lang = (script && scriptTags[script]) || language
  const inline = reading === 'vowels' || reading === 'stress'
  const text = (value: string) => displayText(value, language, script ?? (guides ? reading : undefined))
  function wordText(word: Word) {
    return text(inline && guides && word.reading ? word.reading : word.word_surface)
  }
  function hasReading(word: Word) {
    if (!reading || !word.reading) return false
    if (reading === 'furigana') return /\p{Script=Han}/u.test(word.word_surface)
    if (inline) return word.reading !== displayText(word.word_surface, language)
    return true
  }
  return {
    target: { lang, dir: direction },
    text,
    wordText,
    hasReading,
    ruby: !inline && guides && !!reading,
    guideName: reading && guideNames[reading],
    guides,
    scripts,
    selected,
    error,
    pending,
    changeScript(id: string) {
      select(id)
      setError(false)
      saveSetting(scriptKey, id)
    },
    changeGuides(visible: boolean) {
      toggle(visible)
      saveSetting(readingKey, String(visible))
    },
  }
}

export type ReadingDisplay = ReturnType<typeof useReadingDisplay>

export function ReadingTools({
  display,
  words,
  phonetics,
}: {
  display: ReadingDisplay
  words: Word[]
  phonetics?: { checked: boolean; change: (value: boolean) => void }
}) {
  const { t } = useSite()
  const { scripts, selected, guideName, guides, changeGuides, changeScript, pending, error } = display
  const label = words.some(display.hasReading) ? guideName : undefined
  if (!scripts?.length && !label && !phonetics) return null
  return (
    <div className="reading-tools" role="group" aria-label="Reading aids">
      {!!scripts?.length && (
        <div className="script-options" role="group" aria-label="Writing system" aria-busy={pending}>
          {scripts.map(({ id, label }) => (
            <button key={id} aria-pressed={selected === id} onClick={() => changeScript(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {label && (
        <label>
          <Toggle name={t(label)} checked={guides} change={changeGuides} />
          {t(label)}
        </label>
      )}
      {phonetics && (
        <label>
          <Toggle name={t('Phonetics')} {...phonetics} />
          {t('Phonetics')}
        </label>
      )}
      {pending && <small role="status">Loading Traditional Chinese…</small>}
      {error && (
        <small role="alert">Could not load Traditional Chinese. Check your connection and try again.</small>
      )}
    </div>
  )
}

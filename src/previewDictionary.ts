import { useEffect, useState } from 'react'
import { guestKey, newEntry, readGuest, sampleTrackId, withSample, writeGuest } from './guest'
import type { Library } from './model'

function previewWords(data: Library) {
  const lesson = data.lessons.find((l) => l.track_id === sampleTrackId('es'))
  const saved = new Map<number, string>()
  if (lesson) {
    const entries = data.dictionary.filter((e) => e.lesson_id === lesson.id)
    // Match the exact occurrence, just as the reader does for a repeated word.
    lesson.words.forEach((word, index) => {
      const entry = entries.find(
        (e) => e.cloze_sentence === word.cloze_sentence && e.source_sentence === word.source_sentence,
      )
      if (entry) saved.set(index, entry.id)
    })
  }
  return { lesson, saved }
}

export function usePreviewDictionary() {
  const [saved, setSaved] = useState(() => new Map<number, string>())
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    function refresh(event?: StorageEvent | PageTransitionEvent) {
      if (event && 'persisted' in event && !event.persisted) return
      if (event && 'key' in event && event.key && event.key !== guestKey) return
      setSaved(previewWords(readGuest()).saved)
    }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  function toggleSaved(index: number) {
    // Commit before navigation, re-reading the guest's latest progress from any tab.
    const data = withSample(readGuest(), 'es')
    const { lesson, saved: next } = previewWords(data)
    if (!lesson?.words[index]) return
    const id = next.get(index)
    if (id) {
      data.dictionary = data.dictionary.filter((e) => e.id !== id)
      next.delete(index)
    } else {
      const entry = newEntry(lesson.words[index], lesson)
      data.dictionary.unshift(entry)
      next.set(index, entry.id)
    }
    const success = writeGuest(data)
    setSaveFailed(!success)
    if (success) setSaved(next)
  }

  return { isSaved: (index: number) => saved.has(index), toggleSaved, saveFailed }
}

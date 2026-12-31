import { useEffect, useState } from 'react'
import { accessToken } from '../auth'
import { localRequest } from '../library'
import { nounPicture, nouns } from '../nouns'
import type { Lesson, Word } from '../model'
import '../styles/artwork.css'

export function LessonArtwork({
  lesson: { id, artwork, connector_source },
  user,
  fallback,
}: {
  lesson: Lesson
  user?: string
  fallback: { name: string; src: string }
}) {
  const [cover, setCover] = useState('')
  useEffect(() => {
    if (!artwork) return
    const controller = new AbortController()
    const signal = controller.signal
    let url = ''
    async function load() {
      const response = user
        ? await fetch('/api/artwork/' + encodeURIComponent(id), {
            headers: { Authorization: 'Bearer ' + (await accessToken(user)) },
            signal,
          })
        : await localRequest('artwork', { id }, signal)
      if (!response.ok) return
      const blob = await response.blob()
      if (signal.aborted || !/^image\/(png|jpeg|webp)$/.test(blob.type)) return
      url = URL.createObjectURL(blob)
      setCover(url)
    }
    void load().catch(() => {}) // Keep the built-in engraving when offline.
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [artwork, id, user])

  return (
    <img
      className="engraving"
      data-art={cover ? artwork : fallback.name}
      src={cover || fallback.src}
      alt=""
      title={
        cover ? (artwork === 'publisher' ? 'Image from ' + connector_source : 'AI illustration') : undefined
      }
      fetchPriority="high"
      onError={cover ? () => setCover('') : undefined}
    />
  )
}

export function NounIllustration({ word, language }: { word: Word; language: string }) {
  const name = nounPicture(word, language)
  if (!name) return null
  const index = nouns.indexOf(name)
  const x = ((index % 6) * 100) / 5
  const y = (Math.floor(index / 6) * 100) / 11
  return (
    <span
      className="noun-art"
      aria-hidden="true"
      data-noun={name}
      style={{ backgroundPosition: x + '% ' + y + '%' }}
    />
  )
}

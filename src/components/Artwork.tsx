import { useEffect, useState } from 'react'
import { accessToken } from '../auth'
import { localRequest } from '../library'
import { nounPicture, nouns } from '../nouns'
import type { Lesson, Word } from '../model'
import '../styles/artwork.css'

export function LessonArtwork({
  lesson: { id, artwork },
  user,
  fallback,
}: {
  lesson: Lesson
  user?: string
  fallback: { name: string; src: string }
}) {
  const [cover, setCover] = useState('')
  useEffect(() => {
    // Older editions can still point at an unprocessed publisher photograph.
    // Keep the local engraving until a generated cover replaces that reference.
    if (!artwork || artwork === 'publisher') return
    const controller = new AbortController()
    const signal = controller.signal
    let url = ''
    async function load() {
      const version = artwork === 'generated' ? '' : '?v=2-' + artwork
      const response = user
        ? await fetch('/api/artwork/' + encodeURIComponent(id) + version, {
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
    <>
      {cover && (
        <svg width="0" height="0" aria-hidden="true" className="absolute">
          <defs>
            {/* Keep the paper white and print the generated linework in Pilar's indigo and mauve inks. */}
            <filter id="cover-ink" colorInterpolationFilters="sRGB">
              <feColorMatrix type="saturate" values="0.1" />
              <feComponentTransfer>
                <feFuncR type="table" tableValues=".08 .22 .39 .65 .85 1" />
                <feFuncG type="table" tableValues=".08 .20 .33 .54 .79 1" />
                <feFuncB type="table" tableValues=".18 .32 .46 .73 .86 1" />
              </feComponentTransfer>
            </filter>
          </defs>
        </svg>
      )}
      <img
        className="engraving"
        data-art={cover ? artwork : fallback.name}
        src={cover || fallback.src}
        alt=""
        title={cover ? 'AI illustration' : undefined}
        fetchPriority="high"
        onError={cover ? () => setCover('') : undefined}
      />
    </>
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

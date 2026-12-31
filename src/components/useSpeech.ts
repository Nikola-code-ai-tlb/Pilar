import { useEffect, useRef, useState } from 'react'
import type { Lesson, Speed, AudioTrack } from '../model'
import { localRequest } from '../library'
import { accessToken } from '../auth'
import { variantFor } from '../languages'
import { sentenceRange, spokenChunk } from '../text'
type Rate = Speed | 'fast'

export const stamp = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
const emptyTime = { native: 0, slow: 0 }
function estimated(n: number, step: number): AudioTrack {
  return { url: '', duration: n * step, starts: Array.from({ length: n }, (_, i) => i * step) }
}
function findIndex(starts: number[], time: number) {
  let i = 0
  for (let lo = 0, hi = starts.length - 1; lo <= hi;) {
    const mid = (lo + hi) >> 1
    if (starts[mid] <= time) {
      i = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return i
}
export function useSpeech(lesson: Lesson, language: string, variant?: string) {
  const [speed, setSpeed] = useState<Rate>('native')
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(false)
  const [error, setError] = useState('')
  const [peaks, setPeaks] = useState<number[]>([])
  const [ready, setReady] = useState(false)
  const passage = useRef<HTMLDivElement>(null)
  const progress = useRef<HTMLDivElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const engine = useRef({
    players: {} as Partial<Record<Speed, HTMLAudioElement>>,
    times: { ...emptyTime },
    frame: 0,
    active: -1,
    playing: false,
    loop: false,
    speed: 'native' as Speed,
    fast: false,
    once: false,
    run: 0,
  }).current
  const tracks = useRef(
    lesson.audio || {
      slow: estimated(lesson.words.length, 0.66),
      native: estimated(lesson.words.length, 0.5),
    },
  ).current
  const words = lesson.words
  function playbackRate() {
    return engine.fast ? 1.25 : (tracks[engine.speed].playbackRate ?? 1)
  }
  function paint(t: number, illuminate = true) {
    const track = tracks[engine.speed]
    const clamped = Math.max(0, Math.min(track.duration, t))
    engine.times[engine.speed] = clamped
    if (clock.current) clock.current.textContent = stamp(clamped)
    const index = illuminate ? findIndex(track.starts, clamped) : -1
    if (index !== engine.active) {
      const old = passage.current?.querySelector<HTMLElement>('[data-active=true]')
      const next = passage.current?.querySelector<HTMLElement>('[data-token-index="' + index + '"]')
      if (old) old.dataset.active = 'false'
      if (next) {
        next.dataset.active = 'true'
        if (engine.playing && next.offsetParent) {
          const bounds = next.getBoundingClientRect()
          // The phone toolbar sticks during playback. Account for it and the actual player height.
          const reader = next.closest('.reader')
          const top = reader?.querySelector('.tools')?.getBoundingClientRect().bottom ?? 0
          const bottom =
            reader?.querySelector('.dock-wrap')?.getBoundingClientRect().top ?? window.innerHeight
          if (bounds.top < Math.max(12, top) || bounds.bottom > bottom - 12) {
            next.scrollIntoView({
              block: 'center',
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            })
          }
        }
      }
      engine.active = index
    }
    const pct = ((100 * clamped) / track.duration).toFixed(2) + '%'
    if (progress.current) {
      progress.current.style.setProperty('--played', pct)
      const slider = progress.current.querySelector('[role=slider]')
      slider?.setAttribute('aria-valuetext', stamp(clamped) + ' of ' + stamp(track.duration))
      slider?.setAttribute('aria-valuenow', String(clamped))
    }
    passage.current?.style.setProperty('--listened', pct)
  }
  function pause() {
    engine.run++
    cancelAnimationFrame(engine.frame)
    engine.players[engine.speed]?.pause()
    if (!lesson.audio) window.speechSynthesis?.cancel()
    engine.playing = false
    setPlaying(false)
  }
  function seek(time: number) {
    const player = engine.players[engine.speed]
    const resume = engine.playing
    const restart = resume && (!player || engine.loop || engine.once)
    if (restart) pause()
    if (player) player.currentTime = time
    paint(time)
    if (restart) play()
  }
  function finish() {
    pause()
    engine.once = false
    paint(0, false)
    const player = engine.players[engine.speed]
    if (player) player.currentTime = 0
  }
  function play() {
    setError('')
    const id = ++engine.run
    const player = engine.players[engine.speed]
    const track = tracks[engine.speed]
    const time = engine.times[engine.speed] >= track.duration ? 0 : engine.times[engine.speed]
    const index = findIndex(track.starts, time)
    const { first, last } = sentenceRange(words, index)
    const stop = track.starts[last + 1] ?? track.duration
    const repeat = () => {
      pause()
      seek(track.starts[first])
      play()
    }
    engine.playing = true
    setPlaying(true)
    paint(time)
    function fail() {
      if (engine.run !== id) return
      pause()
      setError('Audio unavailable. Check your connection or install a voice for this language.')
    }
    if (!player) {
      if (!window.speechSynthesis || lesson.audio) {
        fail()
        return
      }
      const chunk = spokenChunk(words, first, index, last)
      const speech = new SpeechSynthesisUtterance(chunk.text)
      speech.lang = variantFor(language, variant)?.id ?? language
      speech.rate = engine.speed === 'slow' ? 0.75 : engine.fast ? 1.25 : 1
      speech.onboundary = (e) => {
        if (engine.run === id) paint(track.starts[index + findIndex(chunk.offsets, e.charIndex)] ?? stop)
      }
      speech.onend = () => {
        if (engine.run !== id) return
        if (engine.loop) repeat()
        else if (engine.once || last === words.length - 1) finish()
        else {
          paint(stop)
          play()
        }
      }
      speech.onerror = fail
      window.speechSynthesis.speak(speech)
      return
    }
    player.playbackRate = playbackRate()
    player.currentTime = time
    player.onended = () => {
      if (engine.run !== id) return
      if (engine.loop) repeat()
      else finish()
    }
    function tick() {
      if (engine.run !== id || !player) return
      if ((engine.loop || engine.once) && player.currentTime >= stop) {
        if (engine.loop) repeat()
        else finish()
        return
      }
      paint(player.currentTime)
      engine.frame = requestAnimationFrame(tick)
    }
    player.play().then(tick).catch(fail)
  }
  function change(rate: Rate) {
    const next = rate === 'fast' ? 'native' : rate
    if (engine.speed === next && engine.fast === (rate === 'fast')) return
    const resume = engine.playing
    const time = engine.times[engine.speed]
    const player = engine.players[engine.speed]
    engine.fast = rate === 'fast'
    setSpeed(rate)
    // A shared recording can change pace without interrupting the current sentence.
    if (player && player === engine.players[next]) {
      engine.times[next] = time
      engine.speed = next
      player.playbackRate = playbackRate()
      return
    }
    const from = tracks[engine.speed],
      to = tracks[next]
    const i = findIndex(from.starts, time)
    const fraction = Math.max(
      0,
      (time - from.starts[i]) / ((from.starts[i + 1] ?? from.duration) - from.starts[i] || 1),
    )
    pause()
    engine.speed = next
    paint(
      time ? to.starts[i] + fraction * ((to.starts[i + 1] ?? to.duration) - to.starts[i]) : 0,
      time > 0 || resume,
    )
    if (resume) play()
  }
  function toggleRepeat() {
    const resume = engine.playing
    pause()
    engine.loop = !engine.loop
    engine.once = false
    setLoop(engine.loop)
    if (resume) play()
  }
  function skip(direction: number) {
    const t = engine.times[engine.speed],
      track = tracks[engine.speed]
    const { first, last } = sentenceRange(words, findIndex(track.starts, t))
    const next =
      direction < 0
        ? t - track.starts[first] > 1
          ? first
          : sentenceRange(words, Math.max(0, first - 1)).first
        : last + 1
    const resume = engine.playing
    pause()
    engine.once = false
    seek(track.starts[next] ?? 0)
    if (resume) play()
  }
  function shadow(rate: Speed) {
    pause()
    engine.loop = false
    setLoop(false)
    change(rate)
    const first = words.findIndex((w) => w.source_sentence.trim() === lesson.shadow.trim())
    seek(tracks[rate].starts[Math.max(first, 0)])
    engine.once = true
    play()
  }
  useEffect(() => {
    let disposed = false
    const urls: string[] = []
    const shared = lesson.audio && tracks.native.url === tracks.slow.url
    function attach(rate: Speed, url: string) {
      const player = new Audio(url)
      player.preload = 'auto'
      player.preservesPitch = true
      engine.players[rate] = player
      if (shared) engine.players.slow = player
      return player
    }
    async function load(rate: Speed) {
      // Skip requests for mounts immediately discarded by React Strict Mode.
      await Promise.resolve()
      if (disposed) return
      const track = tracks[rate]
      // Public samples can stream directly when waveform decoding is unavailable.
      // Private recordings always need the authenticated fetch below.
      const sample = track.url.startsWith('/audio/')
      if (sample && !window.OfflineAudioContext) {
        attach(rate, track.url)
        return
      }
      const headers: HeadersInit = {}
      if (track.url.startsWith('/api/audio/')) {
        headers.Authorization = 'Bearer ' + (await accessToken())
      }
      const response = lesson.audio
        ? await fetch(track.url, { headers })
        : await localRequest('speech', {
            text: lesson.paragraphs.map((p) => p.text).join(' '),
            language,
            variant,
            speed: rate,
          })
      if (!response.ok) throw new Error()
      if (!lesson.audio) {
        const starts = JSON.parse(response.headers.get('X-Starts') || '[]')
        const duration = Number(response.headers.get('X-Duration'))
        if (starts.length !== words.length || !(duration > 0)) throw new Error()
        Object.assign(track, { starts, duration })
      }
      const data = await response.blob()
      if (disposed) return
      const url = URL.createObjectURL(data)
      urls.push(url)
      const player = attach(rate, url)
      // Some WebKit builds support WAV over HTTPS but reject blob media.
      if (sample) {
        player.addEventListener(
          'error',
          () => {
            if (!disposed && player.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED)
              player.src = track.url
          },
          { once: true },
        )
      }
      if (rate === 'native' && window.OfflineAudioContext) {
        data
          .arrayBuffer()
          .then((buffer) => new OfflineAudioContext(1, 1, 16000).decodeAudioData(buffer))
          .then((audio) => {
            if (disposed) return
            const samples = audio.getChannelData(0)
            const step = Math.max(1, Math.floor(samples.length / 112))
            const bars = Array.from({ length: 112 }, (_, i) => {
              let sum = 0
              for (let k = i * step; k < (i + 1) * step; k += 8) sum += Math.abs(samples[k] || 0)
              return Math.sqrt(sum)
            })
            const max = Math.max(0.01, ...bars)
            setPeaks(bars.map((s) => Math.round(9 + (s * 91) / max)))
          })
          .catch(() => {})
      }
    }
    const recordings = [load('native')]
    if (!shared) recordings.push(load('slow'))
    Promise.allSettled(recordings).then((results) => {
      if (disposed) return
      if (lesson.audio && results.some((r) => r.status === 'rejected')) {
        setError('Could not load the recording. Reopen the lesson to try again.')
      } else setReady(true)
    })
    return () => {
      disposed = true
      pause()
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [lesson.id])
  return {
    passage,
    progress,
    clock,
    peaks,
    error,
    speed,
    playing,
    loop,
    ready,
    duration: tracks[speed === 'fast' ? 'native' : speed].duration,
    seek,
    change,
    skip,
    shadow,
    pause,
    toggleRepeat,
    toggle: () => {
      if (engine.playing) pause()
      else {
        engine.once = false
        play()
      }
    },
  }
}
export type Speech = ReturnType<typeof useSpeech>

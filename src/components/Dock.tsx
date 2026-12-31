import { useSite } from '../site'
import { Slider } from 'radix-ui'
import { Play, Pause, SkipBack, SkipForward, Repeat1 } from 'lucide-react'
import { Toggle } from './Common'
import { stamp, type Speech } from './useSpeech'
const bars = Array.from({ length: 112 }, (_, i) => 15 + Math.abs(Math.sin(i * 6.1) * Math.cos(i * 2.7)) * 78)
export function Dock({
  speech,
  phonetic,
  change,
  hasPhonetics,
}: {
  speech: Speech
  phonetic: boolean
  change: (v: boolean) => void
  hasPhonetics: boolean
}) {
  const { t } = useSite()
  const { duration, ready, playing, loop, speed, peaks, error } = speech
  return (
    <div className="dock-wrap">
      {error && (
        <p className="audio-error" role="alert">
          {error}
        </p>
      )}
      <div className="dock" aria-label="Audio player" role="region">
        <div className="transport">
          <button
            className="icon-button"
            aria-label="Previous sentence"
            title="Previous sentence"
            onClick={() => speech.skip(-1)}
          >
            <SkipBack fill="currentColor" />
          </button>
          <button
            className="play"
            aria-label={playing ? t('Pause') : t('Play')}
            disabled={!ready}
            onClick={speech.toggle}
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <button
            className="icon-button"
            aria-label="Next sentence"
            title="Next sentence"
            onClick={() => speech.skip(1)}
          >
            <SkipForward fill="currentColor" />
          </button>
        </div>
        <div className="timeline">
          <span ref={speech.clock}>0:00</span>
          <div ref={speech.progress} className="wave">
            <Slider.Root
              min={0}
              max={duration}
              step={0.1}
              onValueChange={([n]) => speech.seek(n)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault()
                  const value = Number(
                    e.currentTarget.querySelector('[role=slider]')?.getAttribute('aria-valuenow'),
                  )
                  speech.seek(Math.max(0, Math.min(duration, value + (e.key === 'ArrowRight' ? 1 : -1))))
                }
              }}
            >
              <Slider.Track>
                {[false, true].map((played) => (
                  <span key={String(played)} className={played ? 'bars played' : 'bars'}>
                    {(peaks.length ? peaks : bars).map((n, i) => (
                      <i key={i} style={{ height: n + '%' }} />
                    ))}
                  </span>
                ))}
              </Slider.Track>
              <Slider.Thumb aria-label="Seek recording" />
            </Slider.Root>
          </div>
          <span>{stamp(duration)}</span>
        </div>
        <div className="rate">
          <button aria-pressed={speed === 'slow'} onClick={() => speech.change('slow')}>
            0.75×
          </button>
          <button aria-pressed={speed === 'native'} onClick={() => speech.change('native')}>
            1.0×
          </button>
          <button aria-pressed={speed === 'fast'} onClick={() => speech.change('fast')} title="Fast playback">
            1.25×
          </button>
        </div>
        <button
          className="icon-button repeat"
          title="Loop sentence"
          aria-label="Loop sentence"
          aria-pressed={loop}
          onClick={speech.toggleRepeat}
        >
          <Repeat1 />
        </button>
        {hasPhonetics && (
          <div className="phonetic-control">
            <label>
              {t('Phonetics')} <Toggle name={t('Phonetics')} checked={phonetic} change={change} />
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

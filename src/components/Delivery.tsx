import { useState } from 'react'
import { CalendarDays, Pause } from 'lucide-react'
import type { Track } from '../model'
import { ErrorLine } from './Common'

export function Delivery({
  track,
  change,
}: {
  track: Track
  change: (trackId: string, paused: boolean) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function update() {
    setBusy(true)
    setError('')
    try {
      await change(track.id, !track.paused)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="delivery">
      <button className="secondary" onClick={update} disabled={busy}>
        {track.paused ? <CalendarDays /> : <Pause />}
        {busy ? 'Saving…' : track.paused ? 'Resume daily lessons' : 'Pause daily lessons'}
      </button>
      <small role="status">
        {track.paused
          ? 'Paused. Resume at the next scheduled time without catching up on missed days.'
          : 'Daily lessons appear here in Pilar. You can pause and keep your progress.'}
      </small>
      <ErrorLine error={error} />
    </div>
  )
}

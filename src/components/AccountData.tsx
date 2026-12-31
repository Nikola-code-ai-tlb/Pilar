import { useState } from 'react'
import { ChevronDown, Download, Flag } from 'lucide-react'
import { api } from '../library'
import { launch } from '../launch'
import { ErrorLine, Modal } from './Common'

const removal = 'account/deletion'

export function AccountData({ user }: { user: string }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<boolean>()
  const [confirm, setConfirm] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  async function act(action: 'status' | 'export' | 'request' | 'cancel') {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      if (action === 'export') {
        const library = await api(user, 'state')
        const json = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), library }, null, 2)
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
        link.download = 'pilar-learning-data.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        setStatus('Your download is ready. Keep this file private.')
      } else {
        const result = await api(
          user,
          removal,
          action === 'request' ? { confirmation: confirm } : undefined,
          action === 'cancel',
        )
        if (typeof result?.pending !== 'boolean') throw new Error('Could not check your request.')
        setPending(result.pending)
        setConfirm(null)
        if (action === 'cancel') setStatus('Deletion request canceled.')
      }
    } catch {
      if (action !== 'export') setPending(undefined)
      setError(
        action === 'export'
          ? 'Download failed. Please try again.'
          : 'Could not confirm your request status. Check again before continuing.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="data-controls">
      <button
        className="text-button"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          if (!open) {
            setPending(undefined)
            void act('status')
          }
          setOpen(!open)
          setConfirm(null)
        }}
      >
        Manage my data <ChevronDown size={16} />
      </button>
      {open && (
        <div className="flow data-panel" aria-busy={busy}>
          <div>
            <button className="text-button" disabled={busy} onClick={() => act('export')}>
              <Download size={16} /> Download learning data
            </button>
            <small>
              Get a JSON file with your tracks, released lessons, saved words, writing and quiz results. Audio
              files are excluded.
            </small>
          </div>
          <ErrorLine error={error} />
          <div role="status">
            {status && <p>{status}</p>}
            {pending === true && (
              <p>Your deletion request is waiting for review. You can cancel until processing begins.</p>
            )}
            {pending === undefined && busy && 'Checking your request…'}
          </div>
          {pending === undefined ? (
            !busy && (
              <button className="secondary" onClick={() => act('status')}>
                Check again
              </button>
            )
          ) : pending ? (
            <button className="secondary" disabled={busy} onClick={() => act('cancel')}>
              Cancel deletion request
            </button>
          ) : confirm === null ? (
            <button className="text-button" disabled={busy} onClick={() => setConfirm('')}>
              Request account deletion
            </button>
          ) : (
            <form
              className="flow"
              onSubmit={(event) => {
                event.preventDefault()
                if (confirm === 'DELETE' && !busy) void act('request')
              }}
            >
              <p>
                We’ll review your request and permanently remove your account, lessons, saved words, writing
                and recordings. You can cancel before processing begins.
              </p>
              {launch.billing && (
                <p>
                  If you have Pilar Plus, cancel it in Membership &amp; billing first. Your deletion request
                  leaves automatic payments in place.
                </p>
              )}
              <label>
                Type DELETE to confirm
                <input
                  autoComplete="off"
                  value={confirm}
                  disabled={busy}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </label>
              <div className="account-actions">
                <button
                  type="button"
                  className="text-button"
                  disabled={busy}
                  onClick={() => setConfirm(null)}
                >
                  Keep account
                </button>
                <button className="secondary" disabled={confirm !== 'DELETE' || busy}>
                  Send deletion request
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}

export function ReportLesson({ user, lesson }: { user: string; lesson: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('accuracy')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  async function report() {
    setBusy(true)
    setError('')
    try {
      await api(user, 'reports', { lesson_id: lesson, reason })
      setSent(true)
    } catch {
      setError('Could not send your report. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button onClick={() => setOpen(true)}>
        <Flag /> Report a problem
      </button>
      {open && (
        <Modal title="Report a problem" close={() => setOpen(false)}>
          <div className="flow">
            {sent ? (
              <>
                <p role="status">Thanks for letting us know. We’ll review this lesson.</p>
                <button className="primary" onClick={() => setOpen(false)}>
                  Done
                </button>
              </>
            ) : (
              <>
                <label>
                  What went wrong?
                  <select value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy}>
                    <option value="accuracy">Incorrect information</option>
                    <option value="translation">Translation or vocabulary</option>
                    <option value="quiz">Quiz or answer key</option>
                    <option value="audio">Audio or pronunciation</option>
                    <option value="inappropriate">Inappropriate content</option>
                  </select>
                </label>
                <p>
                  We’ll review the lesson linked to your account, including any personal material in the
                  lesson. Your practice answers and writing stay separate.
                </p>
                <ErrorLine error={error} />
                <button className="primary" disabled={busy} onClick={report}>
                  {busy ? 'Sending…' : 'Send report'}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, LoaderCircle, Plus } from 'lucide-react'
import { api, type Override } from '../library'
import { connectors, type ConnectorId, type Track } from '../model'
import { useSite } from '../site'
import { launch } from '../launch'
import { ErrorLine, Modal } from './Common'

type Allowance = { used: number; limit: number; upgrade: boolean }

export function useAllowance(user?: string) {
  const [usage, setUsage] = useState<Allowance>()
  const sequence = useRef(0)
  function refresh() {
    if (!user) return
    const id = ++sequence.current
    api(user, 'allowance')
      .then((next) => {
        if (sequence.current === id) setUsage(next)
      })
      .catch(() => {
        // A failed status check must never prevent a request. The server enforces the allowance.
        if (sequence.current === id) setUsage(undefined)
      })
  }
  useEffect(() => {
    if (!usage) return
    const timer = setTimeout(() => setUsage(undefined), 86400000 - (Date.now() % 86400000))
    return () => clearTimeout(timer)
  }, [usage])
  return { usage, refresh }
}

export function LimitNotice({ usage, plans }: { usage?: Allowance; plans: () => void }) {
  const { t } = useSite()
  if (!usage || usage.used < usage.limit) return null
  return (
    <div role="status" className="limit-notice">
      <span>{t('All {n} daily requests used. Your allowance resets at 00:00 UTC.', usage.limit)}</span>
      {launch.billing && usage.upgrade && (
        <button type="button" className="text-button" onClick={plans}>
          {t('Get 10 a day with Pilar Plus')} <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  )
}

export function ExtraLesson({
  track,
  user,
  submit,
  busy,
  error,
  close,
  usage,
  plans,
}: {
  track: Track
  user?: string
  submit: (choice: Override) => void
  busy: boolean
  error: string
  close: () => void
  usage?: Allowance
  plans: () => void
}) {
  const { t } = useSite()
  const [publisher, select] = useState<ConnectorId | ''>('')
  const exhausted = usage && usage.used >= usage.limit
  return (
    <Modal title={t('Request another lesson')} caption={t('Extra reading')} close={close}>
      <div className="flow" aria-busy={busy}>
        <p>
          {t('Keep today’s lesson and your usual schedule. You can reopen this extra reading in History.')}
        </p>
        {exhausted ? (
          <LimitNotice usage={usage} plans={plans} />
        ) : (
          <>
            <label>
              {t('Source')}
              <select
                value={publisher}
                disabled={busy}
                onChange={(e) => select(e.target.value as ConnectorId)}
              >
                <option value="">{t('Use my topic preferences')}</option>
                {connectors
                  .filter(({ id }) => id !== 'custom' && track.source_preferences?.[id] !== 'hidden')
                  .map(({ id, title }) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
              </select>
            </label>
            {user ? (
              <small>
                {usage && <strong>{t('Requests used today ({n}).', usage.used)} </strong>}
                {t('Each attempt counts, even if it fails.')}{' '}
                {t(
                  launch.billing
                    ? 'Free includes 5 a day and Plus includes 10.'
                    : 'You get 5 requests a day.',
                )}{' '}
                {t('Limits reset at 00:00 UTC.')}
              </small>
            ) : (
              <small>
                {t('Unused samples open immediately. Fresh articles require the local language model.')}
              </small>
            )}
            <button
              className="primary"
              disabled={busy}
              onClick={() => submit(publisher ? { connector_id: publisher } : {})}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spinning" /> {t('Preparing lesson…')}
                </>
              ) : (
                <>
                  <Plus /> {t('Create extra lesson')}
                </>
              )}
            </button>
          </>
        )}
        <ErrorLine error={error} />
      </div>
    </Modal>
  )
}

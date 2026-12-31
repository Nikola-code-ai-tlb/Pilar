import { useEffect, useState } from 'react'
import { ArrowUpRight, Repeat } from 'lucide-react'
import { api } from '../library'
import { launch } from '../launch'
import { ErrorLine, Modal } from './Common'

const labels = {
  active: 'Pilar Plus',
  past_due: 'Payment overdue',
  pending: 'Payment pending',
  canceled: 'Pilar Plus canceled',
  free: 'Free membership',
}
type Status = {
  enabled: boolean
  portal: boolean
  checkout: boolean
  status: keyof typeof labels
  cancelAtPeriodEnd: boolean
  periodEnd: string | null
  billingCountry?: string
  unavailableMarket?: boolean
}

export function Membership({ user, returned, close }: { user: string; returned: string; close: () => void }) {
  const [plan, setPlan] = useState<Status>()
  const [error, report] = useState('')
  const [request, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return
      setRedirecting(false)
      refresh((current) => current + 1)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])
  useEffect(() => {
    let current = true
    setBusy(true)
    report('')
    api(user, 'billing')
      .then((data: Status) => {
        if (!data?.enabled || !Object.hasOwn(labels, data.status)) throw new Error()
        if (current) {
          setPlan(data)
          setConfirmed(false)
        }
      })
      .catch(() => {
        if (!current) return
        setPlan(undefined)
        report('Couldn’t confirm your membership. Your lessons are still available.')
      })
      .finally(() => {
        if (current) setBusy(false)
      })
    return () => {
      current = false
    }
  }, [user, request])

  const end = plan?.periodEnd && new Date(plan.periodEnd).toLocaleDateString('en', { dateStyle: 'long' })
  const unconfirmed = returned === 'success' && plan?.status === 'free'
  const canUpgrade = !unconfirmed && (plan?.status === 'free' || plan?.status === 'canceled')
  const country =
    plan?.billingCountry && /^[A-Z]{2}$/.test(plan.billingCountry)
      ? new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(plan.billingCountry)
      : undefined
  const unavailableMarket = plan?.unavailableMarket || (plan?.billingCountry != null && !country)
  const offer = canUpgrade && plan?.checkout && !unavailableMarket
  const canCheckout = offer && (!country || confirmed)

  async function open(action: 'checkout' | 'portal') {
    if (busy || redirecting || (action === 'checkout' && !canCheckout)) return
    report('')
    setRedirecting(true)
    try {
      const input = action === 'checkout' && country ? { billingCountry: plan?.billingCountry } : {}
      const { url } = await api(user, 'billing/' + action, input)
      const host = action === 'portal' ? 'billing' : 'checkout'
      if (typeof url !== 'string' || !url.startsWith('https://' + host + '.stripe.com/')) throw new Error()
      location.assign(url)
    } catch {
      report('Couldn’t open Stripe. Refresh your membership before trying again.')
      setRedirecting(false)
    }
  }

  return (
    <Modal title="Membership & billing" close={close}>
      <div className="flow" aria-busy={busy || redirecting}>
        {busy ? (
          <p role="status">Checking your membership…</p>
        ) : (
          plan && (
            <>
              <div role="status" className="membership-status">
                <strong>{labels[plan.status]}</strong>
                {returned === 'cancel' && plan.status === 'free' && <p>Checkout closed.</p>}
                {unconfirmed && <p>Payment isn’t confirmed yet. Check again in a moment.</p>}
                <p>
                  Up to <b>{plan.status === 'active' ? 10 : 5} manual lesson requests</b> per day.
                </p>
                {plan.status === 'past_due' && <p>Update your payment method in Stripe.</p>}
                {plan.status === 'pending' && <p>Check your payment in Stripe before trying again.</p>}
                {end &&
                  (plan.cancelAtPeriodEnd ? (
                    <p>Plus ends on {end}. Your free plan continues after that.</p>
                  ) : (
                    plan.status === 'active' && <p>Renews on {end}. Check Stripe for the amount.</p>
                  ))}
              </div>
              {offer && (
                <>
                  <p>
                    <strong>Pilar Plus</strong> doubles your limit to 10 manual requests per day for US$3 a
                    month, including applicable tax.
                  </p>
                  <p>
                    Renews automatically until you cancel through Stripe. Checkout may show your local
                    currency. Receipts come through Link.
                  </p>
                </>
              )}
              {canUpgrade && !offer && (
                <p>
                  {unavailableMarket
                    ? 'New Plus subscriptions are unavailable in your location. Your free plan is still available.'
                    : 'Upgrades are currently unavailable.'}
                </p>
              )}
              <small>
                Track starts, swaps and extra lessons each count as a request, even if generation fails. Limits
                reset at midnight UTC and depend on daily availability. Both plans allow two active schedules.
              </small>
              {offer && country && (
                <label className="billing-country">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={redirecting}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  My billing country is {country}
                </label>
              )}
              {offer && (
                <button
                  className="primary"
                  disabled={redirecting || !canCheckout}
                  onClick={() => open('checkout')}
                >
                  Get Plus for US$3 / month <ArrowUpRight />
                </button>
              )}
              {plan.portal && (
                <>
                  <button className="secondary" disabled={redirecting} onClick={() => open('portal')}>
                    {plan.status === 'canceled' || plan.status === 'free'
                      ? 'View billing history'
                      : 'Manage or cancel Plus'}{' '}
                    <ArrowUpRight />
                  </button>
                  {plan.status !== 'canceled' && plan.status !== 'free' && (
                    <small>
                      To stop payments, cancel in Stripe before your next renewal. Pausing lessons or
                      requesting account deletion leaves billing in place.
                    </small>
                  )}
                </>
              )}
            </>
          )
        )}
        <ErrorLine error={error} />
        {error && launch.contact && (
          <a className="underline" href={'mailto:' + launch.contact}>
            Contact Pilar
          </a>
        )}
        <button className="text-button" disabled={busy || redirecting} onClick={() => refresh(request + 1)}>
          <Repeat size={16} /> {redirecting ? 'Opening Stripe…' : 'Refresh membership'}
        </button>
      </div>
    </Modal>
  )
}

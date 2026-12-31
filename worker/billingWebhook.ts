import Stripe from 'stripe'
import { billingConfig } from './billingPlan.ts'
import { ApiError, query } from './database.ts'

type Ref = string | { id: string } | null | undefined
const id = (ref: Ref) => (typeof ref === 'string' ? ref : ref?.id)

function invoiceOwner(invoice: Stripe.Invoice) {
  return {
    customer: id(invoice.customer),
    subscription: id(invoice.parent?.subscription_details?.subscription),
  }
}

// Follow Stripe's resource relationships instead of trusting emails, custom
// metadata or a client-provided identity. PaymentIntents can cover several invoices.
async function owners(stripe: Stripe, event: Stripe.Event) {
  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
    case 'customer.subscription.deleted':
      return [{ customer: id(event.data.object.customer), subscription: event.data.object.id }]
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.async_payment_failed': {
      const session = event.data.object
      if (session.mode !== 'subscription') return []
      if (session.payment_status === 'unpaid' && event.type !== 'checkout.session.async_payment_failed')
        return []
      return [{ customer: id(session.customer), subscription: id(session.subscription) }]
    }
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.payment_action_required':
    case 'invoice.finalization_failed':
      return [invoiceOwner(event.data.object)]
    case 'charge.dispute.created':
    case 'charge.refunded':
    case 'radar.early_fraud_warning.created': {
      let intent = id(event.data.object.payment_intent)
      if (!intent && event.type !== 'charge.refunded') {
        const charge = id(event.data.object.charge)
        if (charge) intent = id((await stripe.charges.retrieve(charge)).payment_intent)
      }
      if (!intent) return []
      const affected = []
      const payments = stripe.invoicePayments.list({
        payment: { type: 'payment_intent', payment_intent: intent },
        expand: ['data.invoice'],
      })
      for await (const payment of payments) {
        const invoice =
          typeof payment.invoice === 'string'
            ? await stripe.invoices.retrieve(payment.invoice)
            : payment.invoice
        if (!invoice.deleted) affected.push(invoiceOwner(invoice))
      }
      return affected
    }
    default:
      return []
  }
}

const review = new Set([
  'charge.dispute.created',
  'charge.refunded',
  'radar.early_fraud_warning.created',
  'invoice.payment_failed',
  'invoice.payment_action_required',
  'invoice.finalization_failed',
  'checkout.session.async_payment_failed',
])

export async function billingWebhook(env: Env, request: Request) {
  const config = billingConfig(env)
  if (!config) throw new ApiError(503, 'Billing is unavailable.')
  const signature = request.headers.get('stripe-signature')
  if (!signature || !request.body) throw new ApiError(400, 'Missing Stripe signature or event.')

  // Verify the original bytes. Do not trust a Content-Length header or parse
  // JSON before verifying Stripe's signature and timestamp.
  const bytes = new Uint8Array(512 * 1024)
  let used = 0
  for await (const chunk of request.body) {
    if (used + chunk.byteLength > bytes.length) throw new ApiError(413, 'Event is too large.')
    bytes.set(chunk, used)
    used += chunk.byteLength
  }
  let event: Stripe.Event
  try {
    event = await config.stripe.webhooks.constructEventAsync(
      bytes.subarray(0, used),
      signature,
      config.secret,
      300,
      Stripe.createSubtleCryptoProvider(),
    )
  } catch {
    throw new ApiError(400, 'Invalid Stripe signature or event.')
  }
  if (event.livemode !== config.live || event.account) throw new ApiError(400, 'Wrong Stripe environment.')

  // No order-dependent status mutations. Deduplicate each receipt atomically,
  // including retries after a partial failure on a multi-invoice payment.
  const alert = review.has(event.type)
  for (const { customer, subscription } of await owners(config.stripe, event)) {
    if (!customer || !subscription) continue
    const [created] = await query(
      env,
      (sql) => sql`
      insert into pilar.billing_events
        (event_id,subscription_id,customer_id,livemode,event_type,occurred_at,needs_review)
      select ${event.id}, ${subscription}, customer_id, livemode, ${event.type}, to_timestamp(${event.created}), ${alert}
      from pilar.billing_accounts where customer_id = ${customer} and livemode = ${config.live}
      on conflict do nothing returning 1`,
    )
    if (created && alert) console.warn(JSON.stringify({ event: 'billing_review', type: event.type }))
  }
  return { received: true }
}

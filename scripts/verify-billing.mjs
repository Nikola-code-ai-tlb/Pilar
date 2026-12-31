import Stripe from 'stripe'
import { billingConfig, planReady } from '../worker/billingPlan.ts'

// Use a snapshot endpoint for this account with the SDK's pinned API version.
export const requiredBillingEvents = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.payment_action_required',
  'invoice.finalization_failed',
  'charge.dispute.created',
  'charge.refunded',
  'radar.early_fraud_warning.created',
]

async function webhookReady(config, origin) {
  for await (const endpoint of config.stripe.webhookEndpoints.list({ limit: 100 })) {
    if (
      endpoint.status === 'enabled' &&
      endpoint.livemode === config.live &&
      endpoint.api_version === Stripe.API_VERSION &&
      endpoint.url === origin + '/api/billing/webhook' &&
      requiredBillingEvents.every((type) => endpoint.enabled_events.includes(type))
    )
      return true
  }
  return false
}

// Read-only. Stripe does not return the endpoint signing secret after creation.
// A successful delivery test is still needed to prove the secret matches.
export async function verifyBilling(settings) {
  const config = billingConfig(settings)
  if (!config)
    throw new Error(
      'Incomplete billing configuration. Check the Stripe keys, price, portal ID and HTTPS origin.',
    )
  if (config.live && settings.BILLING_CHECKOUT === 'true' && !config.checkout)
    throw new Error(
      'Confirm Stripe Managed Payments eligibility for Pilar Plus before enabling live checkout.',
    )
  let plan, webhook
  try {
    plan = await planReady(config)
    webhook = await webhookReady(config, settings.BILLING_ORIGIN)
  } catch {
    throw new Error(
      'Could not verify Stripe settings. Check the price and portal IDs, API key permissions and network access.',
    )
  }
  if (!plan)
    throw new Error(
      'Expected a tax-inclusive USD 3 monthly SaaS price and an active Pilar portal with cancellation, payment updates and invoice history. See docs/billing.md.',
    )
  if (!webhook)
    throw new Error(
      'Expected an enabled Stripe webhook at the billing origin with API version ' +
        Stripe.API_VERSION +
        ' and all events in docs/billing.md.',
    )
  return { live: config.live, checkout: config.checkout }
}

if (import.meta.main) {
  try {
    const { live, checkout } = await verifyBilling(process.env)
    console.log(
      'Verified Stripe ' +
        (live ? 'live' : 'test') +
        ' price, portal and webhook registration. Checkout is ' +
        (checkout ? 'enabled.' : 'paused.'),
    )
    console.log('Confirm a signed delivery and the end-to-end sandbox flow before accepting payments.')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

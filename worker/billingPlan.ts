import Stripe from 'stripe'
import { isProductionHost, productionOrigin, workersOrigin } from './domains.ts'

type BillingEnv = Env & {
  STRIPE_SECRET_KEY?: string
  STRIPE_WEBHOOK_SECRET?: string
  STRIPE_PRICE_ID?: string
  STRIPE_PORTAL_CONFIGURATION_ID?: string
  BILLING_ORIGIN?: string
  BILLING_CHECKOUT?: string
  BILLING_MANAGED_APPROVED?: string
}

export function billingOriginAllowed(env: BillingEnv, url: URL, webhook = false) {
  if (!env.BILLING_ORIGIN || url.origin === env.BILLING_ORIGIN) return true
  // Stripe can still deliver signed events to its original endpoint during the move.
  return webhook && env.BILLING_ORIGIN === productionOrigin && url.origin === workersOrigin
}

export function billingConfig(env: BillingEnv) {
  const { STRIPE_SECRET_KEY: key, STRIPE_PRICE_ID: price, STRIPE_WEBHOOK_SECRET: secret } = env
  const portal = env.STRIPE_PORTAL_CONFIGURATION_ID
  const site = env.BILLING_ORIGIN ?? ''
  const origin = URL.canParse(site) && new URL(site)
  if (
    !key ||
    !/^[rs]k_(test|live)_\w+$/.test(key) ||
    !secret ||
    !/^whsec_\w+$/.test(secret) ||
    !price ||
    !/^price_\w+$/.test(price) ||
    !portal ||
    !/^bpc_\w+$/.test(portal) ||
    !origin ||
    site !== origin.origin ||
    origin.protocol !== 'https:' ||
    (isProductionHost(origin) && key.includes('_test_'))
  )
    return null
  const live = key.includes('_live_')
  return {
    stripe: new Stripe(key, {
      httpClient: Stripe.createFetchHttpClient(),
      timeout: 8000,
      maxNetworkRetries: 1,
      telemetry: false,
    }),
    secret,
    price,
    portal,
    checkout: env.BILLING_CHECKOUT === 'true' && (!live || env.BILLING_MANAGED_APPROVED === 'true'),
    live,
    back: site + '/?reader=1&billing=',
  }
}

export type Config = NonNullable<ReturnType<typeof billingConfig>>

// Other products on the same Stripe account may use different portal settings.
export async function portalReady({ stripe, portal, live }: Config) {
  const result = await stripe.billingPortal.configurations.retrieve(portal)
  const features = result.features
  return (
    result.id === portal &&
    result.active &&
    result.livemode === live &&
    features.invoice_history.enabled &&
    features.payment_method_update.enabled &&
    features.subscription_cancel.enabled &&
    features.subscription_cancel.mode === 'at_period_end' &&
    !features.subscription_update.enabled
  )
}

export async function planReady(config: Config) {
  const { stripe, price, live } = config
  const [plan, validPortal] = await Promise.all([
    stripe.prices.retrieve(price, { expand: ['product'] }),
    portalReady(config),
  ])
  return !(
    typeof plan.product === 'string' ||
    plan.product.deleted ||
    !plan.product.active ||
    !plan.active ||
    plan.product.tax_code !== 'txcd_10103000' ||
    plan.tax_behavior !== 'inclusive' ||
    plan.livemode !== live ||
    plan.currency !== 'usd' ||
    plan.unit_amount !== 300 ||
    Number(plan.unit_amount_decimal) !== 300 ||
    plan.billing_scheme !== 'per_unit' ||
    plan.transform_quantity ||
    plan.recurring?.interval !== 'month' ||
    plan.recurring.interval_count !== 1 ||
    plan.recurring.usage_type !== 'licensed' ||
    !validPortal
  )
}

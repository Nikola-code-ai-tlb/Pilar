import { billingConfig, planReady, portalReady, type Config } from './billingPlan.ts'
import { ApiError, query } from './database.ts'

type Account = {
  customer_id: string | null
  customer_key: string
  checkout_key: string
  session_id: string | null
}

const unavailable = () => new ApiError(503, 'Billing is unavailable. Please try again later.')
const free = { status: 'free', cancelAtPeriodEnd: false, periodEnd: null }

// Read Stripe directly. A return URL and a delayed or replayed webhook must never
// mark someone paid. An unresolved payment blocks another purchase.
async function membership({ stripe, price }: Config, customer: string) {
  const subscriptions = await stripe.subscriptions.list({
    customer,
    status: 'all',
    limit: 100,
    expand: ['data.latest_invoice'],
  })
  const current = subscriptions.data.find(
    (sub) => sub.status !== 'canceled' && sub.status !== 'incomplete_expired',
  )
  if (!current) {
    if (subscriptions.has_more) return { ...free, status: 'pending' }
    const canceled = subscriptions.data.some((s) => s.status === 'canceled')
    return { ...free, status: canceled ? 'canceled' : 'free' }
  }
  const item = current.items.data.find((i) => i.price.id === price)
  if (!item) return { ...free, status: 'pending' }
  const invoice = current.latest_invoice
  const end = Math.min(current.cancel_at ?? Infinity, item.current_period_end) * 1000
  const paid =
    current.status === 'active' &&
    invoice &&
    typeof invoice !== 'string' &&
    invoice.status === 'paid' &&
    end > Date.now()
  const overdue = ['past_due', 'unpaid'].includes(current.status)
  return {
    status: paid ? 'active' : overdue ? 'past_due' : 'pending',
    cancelAtPeriodEnd: current.cancel_at_period_end || !!current.cancel_at,
    periodEnd: new Date(end).toISOString(),
  }
}

export async function billingStatus(env: Env, user: string) {
  const config = billingConfig(env)
  if (!config) return { ...free, enabled: false, checkout: false, portal: false }
  const [row] = await query<{ customer_id: string | null; deleting: boolean }>(
    env,
    (sql) => sql`
    select (select customer_id from pilar.billing_accounts where user_id = ${user} and livemode = ${config.live}) as customer_id,
      exists(select 1 from pilar.deletion_requests where user_id = ${user}) as deleting`,
  )
  const state = row.customer_id ? await membership(config, row.customer_id) : free
  return {
    ...state,
    enabled: true,
    checkout: config.checkout && !row.deleting && ['free', 'canceled'].includes(state.status),
    portal: !!row.customer_id,
  }
}

function redirect(url: string | null, host: string) {
  if (!url || !url.startsWith('https://' + host + '/')) throw unavailable()
  return { url }
}

export async function billingPortal(env: Env, user: string) {
  const config = billingConfig(env)
  if (!config) throw unavailable()
  const [row] = await query<Account>(
    env,
    (sql) => sql`
    update pilar.billing_accounts set portal_at = now()
    where user_id = ${user} and livemode = ${config.live} and customer_id is not null
    and (portal_at is null or portal_at < now() - interval '3 seconds') returning customer_id`,
  )
  if (!row?.customer_id) throw new ApiError(409, 'Billing portal unavailable. Refresh your membership.')
  if (!(await portalReady(config))) throw unavailable()
  const session = await config.stripe.billingPortal.sessions.create({
    configuration: config.portal,
    customer: row.customer_id,
    return_url: config.back + 'return',
  })
  return redirect(session.url, 'billing.stripe.com')
}

const busy = () =>
  new ApiError(409, 'Checkout is already in progress or unavailable. Refresh your membership.')

// Persist idempotency keys before contacting Stripe. Retries after a network or
// database failure reuse the same customer and the same Checkout Session.
async function reserve(env: Env, user: string, config: Config) {
  const { stripe, live } = config
  const [row] = await query<Account>(
    env,
    (sql) => sql`
    insert into pilar.billing_accounts(user_id, livemode)
    select ${user}, ${live} where not exists(select 1 from pilar.deletion_requests where user_id = ${user})
    on conflict (user_id, livemode) do update set checkout_at = now()
      where billing_accounts.checkout_at < now() - interval '5 seconds'
    returning customer_id, customer_key, checkout_key, session_id`,
  )
  if (!row) throw busy()
  if (!(await planReady(config))) throw unavailable()
  if (row.customer_id) return { ...row, customer_id: row.customer_id }
  const customer = await stripe.customers.create({}, { idempotencyKey: row.customer_key })
  const [linked] = await query(
    env,
    (sql) => sql`
    update pilar.billing_accounts set customer_id = ${customer.id}
    where user_id = ${user} and livemode = ${live} and customer_key = ${row.customer_key}
      and (customer_id is null or customer_id = ${customer.id}) returning 1`,
  )
  if (!linked) throw busy()
  return { ...row, customer_id: customer.id }
}

export async function billingCheckout(env: Env, user: string) {
  const config = billingConfig(env)
  if (!config?.checkout) throw unavailable()
  const { stripe, price, back } = config
  const account = await reserve(env, user, config)
  const customer = account.customer_id
  const previous = account.session_id ? await stripe.checkout.sessions.retrieve(account.session_id) : null
  const state = await membership(config, customer)
  if (!['free', 'canceled'].includes(state.status))
    throw new ApiError(409, 'You already have a subscription. Manage it in the billing portal.')
  let key = account.checkout_key
  if (previous) {
    if (previous.customer !== customer || previous.mode !== 'subscription') throw unavailable()
    if (previous.status === 'open') {
      if (!previous.managed_payments?.enabled) throw unavailable()
      return redirect(previous.url, 'checkout.stripe.com')
    }
    if (previous.status === 'complete') {
      if (typeof previous.subscription !== 'string') throw busy()
      const sub = await stripe.subscriptions.retrieve(previous.subscription)
      if (!['canceled', 'incomplete_expired'].includes(sub.status)) throw busy()
    } else if (previous.status !== 'expired') throw busy()
    const [next] = await query<Account>(
      env,
      (sql) => sql`
      update pilar.billing_accounts set checkout_key = gen_random_uuid(), session_id = null
      where user_id = ${user} and livemode = ${config.live} and checkout_key = ${key} returning checkout_key`,
    )
    if (!next) throw busy()
    key = next.checkout_key
  }

  // Derive the label from the random request UUID so idempotent retries have identical parameters.
  const suffix = key.slice(0, 8).replace(/\d/g, (digit) => String.fromCharCode(103 + Number(digit)))
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      managed_payments: { enabled: true },
      customer,
      line_items: [{ price, quantity: 1 }],
      success_url: back + 'success',
      cancel_url: back + 'cancel',
      integration_identifier: 'pilar_supporter_' + suffix,
    },
    { idempotencyKey: key },
  )
  if (!session.managed_payments?.enabled) throw unavailable()
  const [saved] = await query(
    env,
    (sql) => sql`
    update pilar.billing_accounts set session_id = ${session.id}
    where user_id = ${user} and livemode = ${config.live} and checkout_key = ${key}
      and not exists(select 1 from pilar.deletion_requests where user_id = ${user}) returning 1`,
  )
  if (!saved) throw busy()
  return redirect(session.url, 'checkout.stripe.com')
}

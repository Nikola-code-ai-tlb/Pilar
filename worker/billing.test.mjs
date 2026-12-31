import { test } from 'node:test'
import assert from 'node:assert/strict'
import { URLSearchParams } from 'node:url'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import Stripe from 'stripe'
import { mockDatabase } from '../neon/tests/mock.mjs'
import worker from './index.ts'
import { billingConfig } from './billingPlan.ts'
import { billingStatus } from './billing.ts'
import { Account } from './database.ts'
import { requiredBillingEvents, verifyBilling } from '../scripts/verify-billing.mjs'

const settings = {
  BILLING_ORIGIN: 'https://pilar.invalid',
  BILLING_CHECKOUT: 'true',
  STRIPE_SECRET_KEY: 'rk_test_' + crypto.randomUUID().replaceAll('-', ''),
  STRIPE_WEBHOOK_SECRET: 'whsec_' + crypto.randomUUID().replaceAll('-', ''),
  STRIPE_PRICE_ID: 'price_monthly',
  STRIPE_PORTAL_CONFIGURATION_ID: 'bpc_pilar',
}

test('billing defaults off, requires HTTPS and refuses incomplete credentials', () => {
  assert.equal(billingConfig({}), null)
  assert.equal(billingConfig({ ...settings, STRIPE_PORTAL_CONFIGURATION_ID: 'default' }), null)
  for (const field of Object.keys(settings).filter((key) => key !== 'BILLING_CHECKOUT'))
    assert.equal(billingConfig({ ...settings, [field]: '' }), null)
  for (const site of ['http://pilar.invalid', 'https://attacker@pilar.invalid', 'https://pilar.invalid/foo'])
    assert.equal(billingConfig({ ...settings, BILLING_ORIGIN: site }), null)
  assert.equal(billingConfig({ ...settings, BILLING_CHECKOUT: 'yes' }).checkout, false)
  const publicOrigin = 'https://hellopilar.com'
  for (const site of [
    publicOrigin,
    publicOrigin + '.',
    'https://www.hellopilar.com',
    'https://pilar.nikolamarkovic-idea.workers.dev',
  ])
    assert.equal(billingConfig({ ...settings, BILLING_ORIGIN: site }), null)
  const live = {
    ...settings,
    BILLING_ORIGIN: publicOrigin,
    STRIPE_SECRET_KEY: settings.STRIPE_SECRET_KEY.replace('_test_', '_live_'),
  }
  assert.equal(billingConfig(live).checkout, false)
  assert.equal(billingConfig(live).back, 'https://hellopilar.com/?reader=1&billing=')
  assert.equal(billingConfig({ ...live, BILLING_MANAGED_APPROVED: 'true' }).checkout, true)
})

test('only signed Stripe webhook POSTs still work at the old Worker billing address', async () => {
  const old = 'https://pilar.nikolamarkovic-idea.workers.dev'
  const env = {
    ...settings,
    BILLING_ORIGIN: 'https://hellopilar.com',
    STRIPE_SECRET_KEY: settings.STRIPE_SECRET_KEY.replace('_test_', '_live_'),
  }
  const path = '/api/billing/webhook'
  const body = JSON.stringify({ object: 'event', type: 'customer.created', livemode: true })
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: env.STRIPE_WEBHOOK_SECRET,
  })
  const send = (url, config = env, payload = body) =>
    worker.fetch(
      new Request(url, { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }),
      config,
    )
  assert.deepEqual(await (await send(old + path)).json(), { received: true })
  assert.equal((await send(old + path, env, body + ' ')).status, 400)
  assert.equal((await send(env.BILLING_ORIGIN + path)).status, 200)
  assert.equal((await send('https://www.hellopilar.com' + path)).status, 403)
  assert.equal((await send(old + path, settings)).status, 403)
  assert.equal((await send(old + '/api/billing/checkout')).status, 403)
  assert.equal((await worker.fetch(new Request(old + path), env)).status, 403)
})

test('verified account owns its hosted checkout, subscription lifecycle and billing portal', async (t) => {
  const issuer = 'https://auth.invalid'
  const env = { ...(await mockDatabase(t)), ...settings, NEON_AUTH_URL: issuer + '/db/auth' }
  const { db, user } = env
  const other = crypto.randomUUID()
  await db.query('insert into neon_auth."user" values ($1,false,false)', [other])
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { extractable: true })
  const key = { ...(await exportJWK(publicKey)), alg: 'EdDSA', kid: 'billing' }
  const token = (sub) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'EdDSA', kid: key.kid })
      .setIssuer(issuer)
      .setAudience(issuer)
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(privateKey)
  const [reader, second] = await Promise.all([token(user), token(other)])
  const api = (path = '', body, bearer = reader) =>
    worker.fetch(
      new Request('https://pilar.invalid/api/billing' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: bearer ? 'Bearer ' + bearer : '' },
        body: JSON.stringify(body),
      }),
      env,
    )
  const status = async () => (await api()).json()
  const age = () => db.exec("update pilar.billing_accounts set checkout_at = now() - interval '1 minute'")
  const customer = 'cus_private'
  const price = {
    product: { active: true, tax_code: 'txcd_10103000' },
    tax_behavior: 'inclusive',
    active: true,
    livemode: false,
    currency: 'usd',
    unit_amount: 300,
    unit_amount_decimal: '300',
    billing_scheme: 'per_unit',
    recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
  }
  const features = {
    invoice_history: { enabled: true },
    subscription_cancel: { enabled: true, mode: 'at_period_end' },
    payment_method_update: { enabled: true },
    subscription_update: { enabled: false },
  }
  const configuration = {
    id: settings.STRIPE_PORTAL_CONFIGURATION_ID,
    active: true,
    livemode: false,
    features,
  }
  const subs = []
  const session = {
    id: 'cs_first',
    status: 'open',
    customer,
    mode: 'subscription',
    managed_payments: { enabled: true },
    url: 'https://checkout.stripe.com/c/session',
  }
  const portal = { url: 'https://billing.stripe.com/p/session' }
  const endpoint = {
    api_version: Stripe.API_VERSION,
    livemode: false,
    status: 'enabled',
    enabled_events: requiredBillingEvents,
    url: settings.BILLING_ORIGIN + '/api/billing/webhook',
  }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (location, init) => {
    if (String(location) === env.NEON_AUTH_URL + '/.well-known/jwks.json')
      return Response.json({ keys: [key] })
    const url = new URL(location)
    const path = url.pathname
    const body = new URLSearchParams(init.body)
    calls.push({ path, url, body, method: init.method, headers: new Headers(init.headers) })
    if (path === '/v1/webhook_endpoints') return Response.json({ data: [endpoint], has_more: false })
    if (path === '/v1/customers') return Response.json({ id: customer })
    if (path === '/v1/prices/price_monthly') return Response.json(price)
    if (path === '/v1/billing_portal/configurations/bpc_pilar') return Response.json(configuration)
    if (path === '/v1/subscriptions') return Response.json({ data: subs })
    if (path === '/v1/subscriptions/sub_first') return Response.json(subs[0])
    if (path === '/v1/checkout/sessions' || path === '/v1/checkout/sessions/cs_first')
      return Response.json(session)
    if (path === '/v1/billing_portal/sessions') return Response.json(portal)
    return Response.json({ error: { message: 'private provider error' } }, { status: 400 })
  })

  assert.equal((await api('', undefined, '')).status, 401)
  assert.equal((await api('/checkout', {}, second)).status, 403)
  assert.equal((await api('/checkout', { price: 'price_wrong' })).status, 400)
  assert.equal((await api('/portal', { customer: 'cus_other' })).status, 400)
  assert.equal((await api('/portal', { configuration: 'bpc_other' })).status, 400)
  assert.equal((await api('/portal', {})).status, 409)
  env.STRIPE_WEBHOOK_SECRET = ''
  assert.equal((await status()).enabled, false)
  assert.equal((await api('/checkout', {})).status, 503)
  env.STRIPE_WEBHOOK_SECRET = settings.STRIPE_WEBHOOK_SECRET
  assert.deepEqual(await status(), {
    status: 'free',
    enabled: true,
    portal: false,
    checkout: true,
    cancelAtPeriodEnd: false,
    periodEnd: null,
  })
  assert.equal(calls.length, 0)

  // Deployment preflight must never mutate provider state.
  await assert.rejects(verifyBilling({}), /Incomplete/)
  await assert.rejects(
    verifyBilling({ ...settings, STRIPE_SECRET_KEY: settings.STRIPE_SECRET_KEY.replace('_test_', '_live_') }),
    /eligibility/,
  )
  await assert.rejects(verifyBilling({ ...settings, STRIPE_PRICE_ID: 'price_missing' }), {
    message:
      'Could not verify Stripe settings. Check the price and portal IDs, API key permissions and network access.',
  })
  assert.deepEqual(await verifyBilling(settings), { live: false, checkout: true })
  for (const [object, field, value] of [
    [configuration, 'active', false],
    [configuration, 'livemode', true],
    [configuration, 'id', 'bpc_other'],
    [features.invoice_history, 'enabled', false],
    [features.payment_method_update, 'enabled', false],
    [features.subscription_cancel, 'mode', 'immediately'],
    [features.subscription_update, 'enabled', true],
  ]) {
    const previous = object[field]
    object[field] = value
    await assert.rejects(verifyBilling(settings), /active Pilar portal/)
    object[field] = previous
  }
  endpoint.enabled_events = requiredBillingEvents.slice(1)
  await assert.rejects(verifyBilling(settings), /webhook/)
  endpoint.enabled_events = requiredBillingEvents
  endpoint.livemode = true
  await assert.rejects(verifyBilling(settings), /webhook/)
  endpoint.livemode = false
  price.tax_behavior = 'exclusive'
  await assert.rejects(verifyBilling(settings), /tax-inclusive/)
  price.tax_behavior = 'inclusive'
  price.product.tax_code = null
  await assert.rejects(verifyBilling(settings), /tax-inclusive/)
  price.product.tax_code = 'txcd_10103000'
  assert.ok(calls.every((c) => c.method === 'GET'))

  price.unit_amount = 400
  assert.equal((await api('/checkout', {})).status, 503)
  price.unit_amount = 300
  await age()
  features.subscription_cancel.enabled = false
  assert.equal((await api('/checkout', {})).status, 503)
  features.subscription_cancel.enabled = true
  assert.equal(
    calls.some((c) => c.path === '/v1/checkout/sessions' || c.path === '/v1/customers'),
    false,
  )

  await age()
  const results = await Promise.all([api('/checkout', {}), api('/checkout', {})])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  assert.deepEqual(await results.find((r) => r.ok).json(), { url: session.url })
  const checkoutCalls = () => calls.filter((c) => c.path === '/v1/checkout/sessions')
  const first = checkoutCalls()[0]
  assert.equal(first.body.get('customer'), customer)
  assert.equal(first.body.get('mode'), 'subscription')
  assert.equal(first.body.get('managed_payments[enabled]'), 'true')
  assert.equal(first.body.has('automatic_tax[enabled]'), false)
  assert.equal(first.body.get('line_items[0][price]'), settings.STRIPE_PRICE_ID)
  assert.equal(first.body.get('line_items[0][quantity]'), '1')
  assert.equal(first.body.get('success_url'), settings.BILLING_ORIGIN + '/?reader=1&billing=success')
  assert.equal(first.body.get('cancel_url'), settings.BILLING_ORIGIN + '/?reader=1&billing=cancel')
  assert.match(first.body.get('integration_identifier'), /pilar_supporter_[a-z]{8}$/)
  assert.ok(first.headers.get('Idempotency-Key'))
  assert.equal(calls.filter((c) => c.path === '/v1/customers').length, 1)
  assert.ok(calls.every((c) => c.url.hostname === 'api.stripe.com'))
  assert.ok(calls.every((c) => !String(c.body).includes(user)))
  await age()
  assert.deepEqual(await (await api('/checkout', {})).json(), { url: session.url })
  assert.equal(checkoutCalls().length, 1)
  await db.query('update neon_auth."user" set "emailVerified"=true where id=$1', [other])
  assert.equal((await api('/portal', {}, second)).status, 409)

  // A live key must not resolve the sandbox customer, even for the same user.
  env.STRIPE_SECRET_KEY = settings.STRIPE_SECRET_KEY.replace('_test_', '_live_')
  const beforeLive = calls.length
  assert.equal((await status()).portal, false)
  assert.equal((await api('/portal', {})).status, 409)
  assert.equal(calls.length, beforeLive)
  env.STRIPE_SECRET_KEY = settings.STRIPE_SECRET_KEY

  session.status = 'complete'
  session.subscription = 'sub_first'
  const sub = {
    id: session.subscription,
    customer,
    status: 'active',
    latest_invoice: { status: 'open' },
    items: { data: [{ price: { id: settings.STRIPE_PRICE_ID }, current_period_end: 2000000000 }] },
  }
  subs.push(sub)
  assert.equal((await status()).status, 'pending')
  sub.latest_invoice.status = 'paid'
  assert.deepEqual(await status(), {
    status: 'active',
    enabled: true,
    checkout: false,
    portal: true,
    cancelAtPeriodEnd: false,
    periodEnd: new Date(2000000000000).toISOString(),
  })
  sub.cancel_at_period_end = true
  assert.equal((await status()).cancelAtPeriodEnd, true)
  // Managed Payments can schedule a cancellation with only a timestamp.
  sub.cancel_at_period_end = false
  sub.cancel_at = 2000000000
  assert.equal((await status()).cancelAtPeriodEnd, true)
  sub.cancel_at = null
  for (const phase of ['active', 'past_due', 'unpaid', 'incomplete']) {
    sub.status = phase
    await age()
    assert.equal((await api('/checkout', {})).status, 409)
    assert.equal((await status()).checkout, false)
  }
  assert.equal(checkoutCalls().length, 1)

  env.BILLING_CHECKOUT = 'false'
  assert.equal((await api('/checkout', {})).status, 503)
  configuration.active = false
  assert.equal((await api('/portal', {})).status, 503)
  assert.equal(
    calls.some((c) => c.path === '/v1/billing_portal/sessions'),
    false,
  )
  await db.exec('update pilar.billing_accounts set portal_at = null')
  configuration.active = true
  assert.deepEqual(await (await api('/portal', {})).json(), portal)
  assert.equal(calls.at(-1).body.get('customer'), customer)
  assert.equal(calls.at(-1).body.get('configuration'), settings.STRIPE_PORTAL_CONFIGURATION_ID)
  assert.equal(calls.at(-1).body.get('return_url'), settings.BILLING_ORIGIN + '/?reader=1&billing=return')
  env.BILLING_CHECKOUT = 'true'
  sub.status = 'canceled'
  assert.equal((await status()).status, 'canceled')
  await age()
  assert.equal((await api('/checkout', {})).status, 200)
  assert.equal(checkoutCalls().length, 2)
  assert.notEqual(checkoutCalls()[1].headers.get('Idempotency-Key'), first.headers.get('Idempotency-Key'))
  await db.query('insert into pilar.deletion_requests(user_id) values ($1)', [user])
  await age()
  assert.equal((await status()).checkout, false)
  assert.equal((await api('/checkout', {})).status, 409)
  await assert.rejects(db.query('delete from neon_auth."user" where id=$1', [user]), { code: '23001' })
})

test('Plus requires a currently paid matching subscription only for extra lesson requests', async (t) => {
  const env = { ...settings, ...(await mockDatabase(t)), BILLING_CHECKOUT: 'false' }
  const { db, user } = env
  const account = new Account(env, user)
  const reserve = () => account.reserveGeneration(false, billingStatus)
  const customer = 'cus_reader'
  await db.query('insert into pilar.billing_accounts(user_id,customer_id,livemode) values ($1,$2,false)', [
    user,
    customer,
  ])
  const now = Math.floor(Date.now() / 1000)
  const item = { price: { id: settings.STRIPE_PRICE_ID }, current_period_end: now + 3600 }
  const sub = {
    customer,
    status: 'active',
    latest_invoice: { status: 'paid' },
    items: { data: [item] },
    cancel_at_period_end: true,
    cancel_at: now + 1800,
  }
  let calls = 0
  let available = false
  t.mock.method(globalThis, 'fetch', async (location) => {
    calls++
    const url = new URL(location)
    assert.equal(url.pathname, '/v1/subscriptions')
    assert.equal(url.searchParams.get('customer'), customer)
    if (!available) return Response.json({ error: { message: 'unavailable' } }, { status: 403 })
    return Response.json({ data: [sub], has_more: false })
  })
  for (let i = 0; i < 5; i++) {
    await reserve()
    await db.exec('update pilar.generation_usage set previous_attempt = null, last_attempt = null')
  }
  assert.equal(calls, 0)
  await assert.rejects(reserve())
  assert.equal(calls, 1)
  available = true
  for (const status of ['past_due', 'canceled', 'unpaid', 'trialing', 'incomplete']) {
    sub.status = status
    await assert.rejects(reserve(), /00:00 UTC/)
  }
  sub.status = 'active'
  sub.latest_invoice.status = 'open'
  await assert.rejects(reserve(), /00:00 UTC/)
  sub.latest_invoice.status = 'paid'
  item.price.id = 'price_unrelated'
  await assert.rejects(reserve(), /00:00 UTC/)
  item.price.id = settings.STRIPE_PRICE_ID
  sub.cancel_at = now - 60
  await assert.rejects(reserve(), /00:00 UTC/)
  sub.cancel_at = now + 1800
  item.current_period_end = now - 60
  await assert.rejects(reserve(), /00:00 UTC/)
  assert.equal((await db.query('select attempts from pilar.generation_usage')).rows[0].attempts, 5)
  item.current_period_end = now + 3600
  await reserve()
  sub.cancel_at = null
  await reserve()
  assert.equal((await db.query('select attempts from pilar.generation_usage')).rows[0].attempts, 7)
})

test('Stripe webhook checks signatures, replay, environment and ownership, and queues risk for review', async (t) => {
  const env = { ...settings, ...(await mockDatabase(t, crypto.randomUUID(), true)) }
  const { db, user } = env
  const customer = 'cus_test'
  await db.query('insert into pilar.billing_accounts(user_id,customer_id,livemode) values ($1,$2,false)', [
    user,
    customer,
  ])
  const invoice = { customer, parent: { subscription_details: { subscription: 'sub_reader' } } }
  const event = (type, object) => ({
    id: 'evt_' + crypto.randomUUID(),
    created: 1700000000,
    type,
    object: 'event',
    livemode: false,
    data: { object },
  })
  const send = (e, options, modified = '') => {
    const payload = JSON.stringify(e)
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: env.STRIPE_WEBHOOK_SECRET,
      ...options,
    })
    return worker.fetch(
      new Request('https://pilar.invalid/api/billing/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': signature },
        body: payload + modified,
      }),
      env,
    )
  }
  const rows = async () => (await db.query('select * from pilar.billing_events')).rows
  const paid = event('invoice.paid', invoice)
  assert.equal((await send(paid, {}, ' ')).status, 400)
  assert.equal((await send(paid, { timestamp: 1 })).status, 400)
  assert.equal((await send(paid, { secret: 'invalid' })).status, 400)
  assert.equal((await send({ ...paid, livemode: true })).status, 400)
  assert.equal((await send(event('invoice.paid', { ...invoice, customer: 'cus_unknown' }))).status, 200)
  const session = { customer, subscription: 'sub_reader', mode: 'subscription', payment_status: 'unpaid' }
  await send(event('checkout.session.completed', session))
  assert.deepEqual(await rows(), [])
  const both = await Promise.all([send(paid), send(paid)])
  assert.ok(both.every((r) => r.ok))
  assert.equal((await rows()).length, 1)
  await send(event('checkout.session.async_payment_succeeded', { ...session, payment_status: 'paid' }))
  await send(event('customer.subscription.deleted', { id: session.subscription, customer }))
  await send(event('customer.subscription.created', { id: session.subscription, customer }))
  await send(event('invoice.payment_failed', invoice))
  assert.equal((await rows()).length, 5)

  const paths = []
  t.mock.method(globalThis, 'fetch', async (location) => {
    const url = new URL(location)
    paths.push(url.pathname)
    if (url.pathname === '/v1/charges/ch_test') return Response.json({ payment_intent: 'pi_refund' })
    if (
      url.pathname === '/v1/invoice_payments' &&
      url.searchParams.get('payment[payment_intent]') === 'pi_refund'
    )
      return Response.json({ object: 'list', data: [{ invoice }], has_more: false })
    return Response.json({ error: { message: 'Unexpected Stripe resource' } }, { status: 400 })
  })
  for (const type of ['charge.refunded', 'charge.dispute.created', 'radar.early_fraud_warning.created']) {
    const risk = event(
      type,
      type === 'charge.refunded' ? { payment_intent: 'pi_refund' } : { charge: 'ch_test' },
    )
    assert.equal((await send(risk)).status, 200)
  }
  assert.equal(paths.length, 5)
  const receipts = await rows()
  assert.equal(receipts.filter((r) => r.needs_review).length, 4)
  assert.ok(receipts.every((r) => r.subscription_id === session.subscription && r.customer_id === customer))
  await db.query('delete from pilar.billing_accounts where user_id=$1', [user])
  assert.deepEqual(await rows(), [])
})

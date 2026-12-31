import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutMarket } from './markets.ts'

test('new live purchases require edge geolocation in a covered market', () => {
  const live = { STRIPE_SECRET_KEY: 'rk_live_dummy' }
  for (const country of ['CH', 'CA', 'GB', 'US', 'PT', 'DE', 'AU', 'MX'])
    assert.equal(checkoutMarket({ cf: { country } }, live), country)
  const forged = new Request('https://pilar.invalid/', { headers: { 'CF-IPCountry': 'US' } })
  assert.equal(checkoutMarket(forged, live), null)
  for (const country of ['XX', 'T1', 'AR', 'RS', 'us', ''])
    assert.equal(checkoutMarket({ cf: { country } }, live), null)
  const serbia = { cf: { country: 'RS' } }
  assert.equal(checkoutMarket(serbia, { ...live, BILLING_SERBIA: 'true' }), 'RS')
  assert.equal(checkoutMarket(serbia, { STRIPE_SECRET_KEY: 'rk_test_dummy' }), undefined)
})

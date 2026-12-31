// US merchant, personal digital subscriptions. Review before adding markets.
// https://docs.stripe.com/payments/managed-payments/tax-compliance
const covered = new Set(
  (
    'CM EG GH KE NG UG ZA ZM ZW AM AU AZ BN GE HK ID IL IN JP KG KR KW KZ LA MO MY NP NZ PH QA SA SG TH TJ TR TW VN ' +
    'AL BY CH GB GI IS LI MD NO UA AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK ' +
    'BB BM KY MX VG CA US'
  ).split(' '),
)

// Undefined is sandbox or disabled. Null means sales are unavailable here.
// Only the edge's estimate is trusted. The buyer must confirm it at checkout.
export function checkoutMarket(
  request: Request,
  env: Env & { STRIPE_SECRET_KEY?: string; BILLING_SERBIA?: string },
) {
  if (!/^[sr]k_live_/.test(env.STRIPE_SECRET_KEY ?? '')) return undefined
  const country = request.cf?.country
  if (country === 'RS' && env.BILLING_SERBIA === 'true') return country
  return typeof country === 'string' && covered.has(country) ? country : null
}

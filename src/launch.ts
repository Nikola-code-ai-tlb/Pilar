// Public, build-time settings. The Worker verifies Plus before allowing extra requests.
export function launchSettings(env: Record<string, string | undefined>) {
  function setting(key: string, max = 200) {
    const value = env[key]?.trim() ?? ''
    if (value.length > max || /[\r\n]/.test(value)) throw new Error('Invalid ' + key)
    return value
  }
  function https(key: string, host?: string, prefix = '/') {
    const value = setting(key, 500)
    if (!value) return ''
    const url = URL.canParse(value) && new URL(value)
    if (
      !url ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      (host &&
        (url.hostname !== host ||
          !url.pathname.startsWith(prefix) ||
          url.pathname === prefix ||
          url.search ||
          url.hash))
    )
      throw new Error('Invalid ' + key)
    return url.href
  }
  const auth = https('VITE_NEON_AUTH_URL')
  if (auth && (new URL(auth).search || new URL(auth).hash)) throw new Error('Invalid VITE_NEON_AUTH_URL')
  const billing = setting('VITE_BILLING') === 'true'
  const google = setting('VITE_GOOGLE_AUTH') === 'true'
  if (!auth && (billing || google)) throw new Error('Memberships and Google require VITE_NEON_AUTH_URL.')
  const checkout = https('VITE_SUPPORT_CHECKOUT', 'buy.stripe.com')
  const portal = https('VITE_SUPPORT_PORTAL', 'billing.stripe.com', '/p/login/')
  const price = setting('VITE_SUPPORT_MONTHLY_PRICE', 24)
  if (billing && (checkout || portal || price))
    throw new Error('Remove legacy support links before enabling account billing.')
  if (checkout && (!portal || !price))
    throw new Error('Monthly support needs both a displayed price and a billing portal.')
  const name = setting('VITE_SPONSOR_NAME', 50)
  const message = setting('VITE_SPONSOR_MESSAGE', 120)
  const url = https('VITE_SPONSOR_URL')
  if ((name || message || url) && !(name && message && url))
    throw new Error('Set all three sponsor fields or leave them all blank.')
  const contact = setting('VITE_CONTACT_EMAIL', 160)
  if (contact && !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact))
    throw new Error('Invalid VITE_CONTACT_EMAIL')
  const site = https('VITE_PILAR_ORIGIN')
  return {
    connected: !!auth,
    google,
    billing,
    checkout,
    portal,
    price,
    contact,
    origin: site ? new URL(site).origin : '',
    sponsor: name ? { name, message, url } : null,
  }
}

export const launch = launchSettings(import.meta.env ?? {})

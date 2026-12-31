import { expect } from '@playwright/test'
import { test as connected, jwt } from './connected'

const checkout = 'https://checkout.stripe.com/c/pay/test'
const portal = 'https://billing.stripe.com/p/session/test'
const upgradeButton = 'Get Plus for US$3 / month'
const manageButton = 'Manage or cancel Plus'
const free = {
  enabled: true,
  status: 'free',
  checkout: true,
  portal: false,
  cancelAtPeriodEnd: false,
  periodEnd: null,
}
const active = { ...free, status: 'active', checkout: false, portal: true, periodEnd: '2030-01-17T12:00:00Z' }

type Billing = {
  plan: (typeof free | typeof active) & { billingCountry?: string; unavailableMarket?: boolean }
  response: number
  checkout: string
  portal: string
  posts: string[]
  reads: number
}

const test = connected.extend<{ billing: Billing }>({
  billing: async ({ page, pilot, baseURL }, run) => {
    pilot.account = 'existing'
    const state: Billing = { plan: free, response: 200, checkout, portal, posts: [], reads: 0 }
    // Fake the exact destinations too. Any other external request is rejected
    // by the shared connected fixture, including redirects to lookalike hosts.
    for (const target of [checkout, portal]) {
      await page.route(target, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<p>Hosted test page</p>' }),
      )
    }
    await page.route(
      (url) => url.origin === baseURL && /^\/api\/billing(\/|$)/.test(url.pathname),
      async (route) => {
        const request = route.request()
        expect(request.headers().authorization).toBe('Bearer ' + jwt)
        const path = new URL(request.url()).pathname
        if (path === '/api/billing') {
          expect(request.method()).toBe('GET')
          state.reads++
          return route.fulfill({
            status: state.response,
            json: state.response === 200 ? state.plan : { error: 'Private details' },
          })
        }
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual(
          path === '/api/billing/checkout' && state.plan.billingCountry
            ? { billingCountry: state.plan.billingCountry }
            : {},
        )
        expect(['/api/billing/checkout', '/api/billing/portal']).toContain(path)
        state.posts.push(path)
        return route.fulfill({ json: { url: path.endsWith('/checkout') ? state.checkout : state.portal } })
      },
    )
    await run(state)
  },
})

test.describe('@membership', () => {
  test('a fifth request offers Plus without opening checkout, paid members see only reset time', async ({
    page,
    billing,
  }) => {
    let used = 4
    await page.route('**/api/allowance', (route) =>
      route.fulfill({
        json: { used, limit: used === 10 ? 10 : 5, upgrade: used === 5 },
      }),
    )
    await page.route('**/api/extra', (route) => {
      expect(route.request().postDataJSON().lesson_id).toBe('demo-1')
      used++
      return route.fulfill({ status: 503, json: { error: 'Cannot prepare the requested lesson.' } })
    })
    await page.goto('/?reader=1')
    const request = page.getByRole('button', { name: 'Extra lesson', exact: true })
    await request.click()
    await expect(page.getByRole('dialog')).toContainText('4 requests used')
    await page.getByRole('button', { name: 'Create extra lesson' }).click()
    await page.getByRole('button', { name: /Get 10 a day/ }).click()
    await expect(page.getByRole('button', { name: upgradeButton })).toBeVisible()
    expect(billing.posts).toEqual([])
    await page.keyboard.press('Escape')
    used = 10
    await request.click()
    await expect(page.getByRole('dialog')).toContainText('All 10 daily requests used')
    await expect(page.getByRole('button', { name: /Get 10 a day/ })).toHaveCount(0)
  })
  test('Plus opens membership after Google sign-in without starting a payment', async ({
    page,
    pilot,
    billing,
  }) => {
    pilot.account = 'guest'
    await page.setViewportSize({ width: 320, height: 664 })
    await page.goto('/')
    const section = page.locator('#membership')
    await expect(section).toContainText('5 lessons')
    await expect(section).toContainText('10 manual lesson requests')
    await expect(section).toContainText('US$3 a month')
    await expect(section).toContainText('Applicable tax included')
    await expect(section).not.toContainText('Support')
    await section.getByRole('button', { name: 'Sign in for Plus' }).click()
    await page.getByRole('button', { name: 'Sign in with Google' }).click()
    const dialog = page.getByRole('dialog', { name: 'Membership & billing' })
    await expect(dialog.getByRole('button', { name: upgradeButton })).toBeEnabled()
    expect(billing.posts).toEqual([])
    await page.reload()
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible()
    await expect(dialog).toHaveCount(0)
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { name: 'Pilar Plus and billing' })).toBeVisible()
    await expect(page.getByText(/Pilar never stores your card number/)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  })

  test('a free member can start hosted Checkout from their profile on a phone', async ({ page, billing }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/?reader=1')
    await page.getByRole('button', { name: 'Profile and settings' }).click()
    await page.getByRole('button', { name: 'Membership & billing' }).click()
    const dialog = page.getByRole('dialog', { name: 'Membership & billing' })
    await expect(dialog).toContainText('Free membership')
    await expect(dialog).toContainText('5 manual lesson requests')
    await expect(dialog).toContainText('10 manual requests')
    await expect(dialog).toContainText('including applicable tax')
    await expect(dialog).toContainText('daily availability')
    await expect(dialog).toContainText('Renews automatically')
    await expect(dialog.getByRole('checkbox')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: manageButton })).toHaveCount(0)
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialog.getByRole('button', { name: upgradeButton }).click()
    await expect(page).toHaveURL(checkout)
    expect(billing.posts).toEqual(['/api/billing/checkout'])
  })

  test('checkout requires confirmation of the current billing country on a phone', async ({
    page,
    billing,
  }) => {
    billing.plan = { ...free, billingCountry: 'US' }
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/?reader=1&billing=return')
    const dialog = page.getByRole('dialog')
    const buy = dialog.getByRole('button', { name: upgradeButton })
    await expect(buy).toBeDisabled()
    await dialog.getByRole('checkbox', { name: 'My billing country is United States' }).check()
    await expect(buy).toBeEnabled()
    billing.plan = { ...free, billingCountry: 'CA' }
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    const confirm = dialog.getByRole('checkbox', { name: 'My billing country is Canada' })
    await expect(confirm).not.toBeChecked()
    await expect(buy).toBeDisabled()
    expect(billing.posts).toEqual([])
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await confirm.check()
    await buy.click()
    await expect(page).toHaveURL(checkout)
    expect(billing.posts).toEqual(['/api/billing/checkout'])
  })

  test('a location restriction blocks new purchases and leaves the billing portal available', async ({
    page,
    billing,
  }) => {
    billing.plan = { ...free, checkout: false, unavailableMarket: true }
    await page.goto('/?reader=1&billing=return')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('unavailable in your location')
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    billing.plan = { ...active, billingCountry: 'US', unavailableMarket: true }
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    await expect(dialog.getByRole('checkbox')).toHaveCount(0)
    await dialog.getByRole('button', { name: manageButton }).click()
    await expect(page).toHaveURL(portal)
    expect(billing.posts).toEqual(['/api/billing/portal'])
  })

  test('success does not grant paid status or open a second checkout before server confirmation', async ({
    page,
    billing,
    baseURL,
  }) => {
    await page.goto('/?reader=1&billing=success')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Free membership')
    await expect(dialog).toContainText('confirmed yet')
    await expect(page).toHaveURL(baseURL + '/?reader=1')
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    billing.plan = active
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    await expect(dialog).toContainText('Pilar Plus')
    await expect(dialog).toContainText('10 manual lesson requests')
    await expect(dialog).toContainText('Renews on January 17, 2030')
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    expect(billing.posts).toEqual([])
    await dialog.getByRole('button', { name: manageButton }).click()
    await expect(page).toHaveURL(portal)
    expect(billing.posts).toEqual(['/api/billing/portal'])
  })

  test('past due, pending and scheduled cancellation direct readers to manage billing', async ({
    page,
    billing,
  }) => {
    billing.plan = { ...active, status: 'past_due' }
    await page.goto('/?reader=1&billing=portal')
    const dialog = page.getByRole('dialog')
    const refresh = dialog.getByRole('button', { name: 'Refresh membership' })
    await expect(dialog).toContainText('Payment overdue')
    await expect(dialog).toContainText('5 manual lesson requests')
    await expect(dialog).toContainText('Update your payment method')
    await expect(dialog.getByRole('button', { name: manageButton })).toBeEnabled()
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    billing.plan = { ...active, status: 'pending' }
    await refresh.click()
    await expect(dialog).toContainText('Payment pending')
    billing.plan = { ...active, cancelAtPeriodEnd: true }
    await refresh.click()
    await expect(dialog).toContainText('Plus ends on January 17, 2030')
    await expect(dialog).toContainText('10 manual lesson requests')
    await expect(dialog).not.toContainText('Renews on')
    billing.plan = { ...free, status: 'canceled', portal: true }
    await refresh.click()
    await expect(dialog).toContainText('Pilar Plus canceled')
    await expect(dialog).toContainText('5 manual lesson requests')
    await expect(dialog.getByRole('button', { name: 'View billing history' })).toBeEnabled()
    await expect(dialog.getByRole('button', { name: upgradeButton })).toBeEnabled()
    expect(billing.posts).toEqual([])
  })

  test('pausing purchases preserves active Plus management and the free plan', async ({ page, billing }) => {
    billing.plan = { ...free, checkout: false }
    await page.goto('/?reader=1&billing=return')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Upgrades are currently unavailable')
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    billing.plan = active
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    await expect(dialog).toContainText('10 manual lesson requests')
    await expect(dialog.getByRole('button', { name: manageButton })).toBeEnabled()
    expect(billing.posts).toEqual([])
  })

  test('payment actions refuse a lookalike Checkout host and a mismatched portal destination', async ({
    page,
    billing,
  }) => {
    billing.checkout = 'https://checkout.stripe.com.example.test/pay'
    billing.portal = checkout
    await page.goto('/?reader=1&billing=cancel')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Checkout closed')
    await dialog.getByRole('button', { name: upgradeButton }).click()
    await expect(dialog.getByRole('alert')).toContainText('open Stripe')
    billing.plan = active
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    await dialog.getByRole('button', { name: manageButton }).click()
    await expect(dialog.getByRole('alert')).toContainText('open Stripe')
    expect(billing.posts).toEqual(['/api/billing/checkout', '/api/billing/portal'])
  })

  test('an unavailable or disabled backend closes payment options and allows a retry', async ({
    page,
    billing,
  }) => {
    billing.response = 503
    await page.goto('/?reader=1&billing=success')
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('still available')
    await expect(dialog).not.toContainText('Private details')
    await expect(dialog.getByRole('link', { name: 'Contact Pilar' })).toHaveAttribute(
      'href',
      'mailto:feedback@example.test',
    )
    billing.plan = { ...free, enabled: false, checkout: false }
    billing.response = 200
    await dialog.getByRole('button', { name: 'Refresh membership' }).click()
    await expect.poll(() => billing.reads).toBeGreaterThan(1)
    await expect(dialog.getByRole('alert')).toBeVisible()
    await expect(dialog.getByRole('button', { name: upgradeButton })).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: manageButton })).toHaveCount(0)
    expect(billing.posts).toEqual([])
  })

  test('a signed-out return opens sign-in without reading billing', async ({ page, billing, pilot }) => {
    pilot.account = 'guest'
    await page.goto('/?reader=1&billing=success')
    await expect(page.getByRole('dialog').getByLabel('Email')).toBeVisible()
    expect(billing.reads).toBe(0)
    expect(billing.posts).toEqual([])
  })
})

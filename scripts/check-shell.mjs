import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { loadEnv } from 'vite'

// Exercise the actual prerendered client with its generated security policy.
// Route every request locally, including a signed-out reply for connected builds.
const site = 'https://pilar.example.test'
const publicOrigin = process.argv.includes('--production')
  ? loadEnv('production', process.cwd(), 'VITE_PILAR_ORIGIN').VITE_PILAR_ORIGIN
  : undefined
const headers = await readFile('dist/client/_headers', 'utf8')
const csp = headers.match(/Content-Security-Policy: (.+)/)?.[1]
assert.ok(csp)
const auth = csp.match(/connect-src 'self' (https:\/\/[^; ]+)/)?.[1]
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 160))
  })
  await page.route('**/*', async (route) => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin === auth && pathname.endsWith('/get-session'))
      return route.fulfill({
        headers: { 'access-control-allow-origin': site, 'access-control-allow-credentials': 'true' },
        json: null,
      })
    if (origin !== site || !/^\/[\w./-]*$/.test(pathname) || pathname.includes('..')) {
      errors.push('Unexpected request to ' + origin)
      return route.abort()
    }
    const asset = pathname === '/' ? '/index.html' : pathname === '/privacy' ? '/privacy.html' : pathname
    return route.fulfill({
      path: 'dist/client' + asset,
      headers: { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff' },
    })
  })
  const homepage = await page.goto(site)
  assert.match(await homepage.text(), /Learn a language/)
  await page.locator('.intro:not([inert] *) h1').waitFor()
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  if (process.argv.includes('--production')) {
    assert.ok(auth)
    await page.getByRole('button', { name: 'Start learning free' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Email').waitFor()
    assert.equal(
      await dialog.getByRole('button', { name: /Google/i }).count(),
      Number(process.argv.includes('--google')),
    )
    await page.keyboard.press('Escape')
    assert.equal(
      await page.locator('#membership').getByText(/US\$3/).count(),
      Number(process.argv.includes('--membership')),
    )
  }
  await page.goto(site + '/?sample=es')
  await page.getByRole('heading', { name: 'El Partenón' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Join free' }).count(), auth ? 1 : 0)
  if (process.argv.includes('--email-only')) {
    assert.ok(auth, 'The email beta must have a connected Auth endpoint.')
    await page.getByRole('button', { name: 'Join free' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Email').waitFor()
    assert.equal(await dialog.getByRole('button', { name: /Google/i }).count(), 0)
    await dialog.getByRole('link', { name: 'Privacy notice' }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await dialog.getByRole('button', { name: 'Forgot password?' }).waitFor()
    assert.equal(await dialog.getByRole('button', { name: /Google/i }).count(), 0)
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width > 768 ? 900 : 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.locator('.invite-trigger').click()
    const invitation = page.getByLabel('Invitation link')
    await invitation.waitFor()
    if (publicOrigin) assert.equal(await invitation.inputValue(), new URL('/?sample=es', publicOrigin).href)
    await page.keyboard.press('Escape')
  }
  await page.evaluate(() => globalThis.localStorage.setItem('pilar.theme', 'dark'))
  await page.goto(site + '/privacy')
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  await page.getByRole('heading', { level: 1, name: 'Privacy at Pilar' }).waitFor()
  if (process.argv.includes('--email-only'))
    assert.equal(await page.getByRole('heading', { name: 'Optional support and sponsors' }).count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  assert.deepEqual(errors, [])
  console.log(
    'Production shell passed with the generated CSP, privacy notice, sample audio and five viewport sizes.',
  )
} finally {
  await browser.close()
}

import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('invites share only a bundled language and preserve each guest library', async ({
  page,
  context,
  baseURL,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/?reader=1&lesson=private#writing')
  await page.locator('.invite-trigger').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Sample language').selectOption('es')
  const link = baseURL + '/?sample=es'
  await expect(dialog.getByLabel('Invitation link')).toHaveValue(link)
  await dialog.getByRole('button', { name: 'Copy link' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Link copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)
  await page.goto(link)
  await expect(page.locator('h1')).toHaveText('El Partenón')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
  await page.locator('[data-token-index="0"]').click()
  await page.getByText('Save to dictionary').click()
  await expect(page.getByText('Saved to dictionary')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Try a sample language').selectOption('ru')
  await expect(page.locator('h1')).toHaveText('Афинский Акрополь')
  await page.goto(link)
  await expect(page.locator('[data-token-index="0"]')).toHaveAttribute('data-saved', 'true')
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await expect(page.locator('.track-list strong')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'About & privacy' }).click()
  await expect(dialog).toContainText('Sample progress')
  await expect(dialog.getByRole('link')).toHaveCount(1)
  await expect(dialog.getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/privacy')
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Practice' }).click()
  for (const group of await page.locator('.practice fieldset').all())
    await group.getByRole('button').first().click()
  await page.getByRole('button', { name: 'Complete lesson' }).click()
  await expect(page.getByText(/Drum 1 complete/)).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Advertisement' })).toHaveCount(0)
})

test('privacy is public, readable on small screens and omits unconfigured services', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.addInitScript(() => localStorage.setItem('pilar.theme', 'dark'))
  await page.goto('/privacy')
  await expect(page).toHaveTitle('Privacy at Pilar')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy at Pilar')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const notice = page.getByRole('main')
  await expect(notice).toContainText('Manage my data')
  await expect(notice).toContainText('Neon Auth')
  await expect(notice).toContainText('Cloudflare Workers AI')
  await expect(notice).not.toContainText(/Stripe|sponsor/i)
  await expect(notice.locator('a[href^="mailto:"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const audit = await new AxeBuilder({ page }).analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await notice.getByRole('link', { name: 'Back to Pilar' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Learn a language')
})

test('a private browser can read a sample even if storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Unavailable')
      },
    })
  })
  await page.goto('/?sample=fr')
  await expect(page.getByRole('alert')).toContainText('Browser storage is unavailable')
  await expect(page.locator('h1')).toHaveText('Le Parthénon')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
  await page.getByLabel('Try a sample language').selectOption('de')
  await expect(page.locator('h1')).toHaveText('Der Parthenon')
})

test('the sample and invite dialog fit narrow screens and expose accessible controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/?sample=it')
  await expect(page.getByLabel('Try a sample language')).toHaveValue('it')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const audit = await new AxeBuilder({ page }).analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await page.locator('.invite-trigger').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const dialogAudit = await new AxeBuilder({ page }).include('[role="dialog"]').analyze()
  expect(dialogAudit.violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

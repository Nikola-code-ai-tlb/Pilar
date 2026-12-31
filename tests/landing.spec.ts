import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('public homepage plays a real sample and opens the selected lesson', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Learn a language')
  const play = page.getByRole('button', { name: 'Hear a sample' })
  await play.click()
  await page.getByRole('button', { name: 'Pause Spanish' }).click()
  await expect(play).toBeVisible()
  await page.getByRole('button', { name: 'All 18 languages' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('listitem')).toHaveCount(18)
  await expect(dialog.getByRole('link')).toHaveCount(5)
  await dialog.getByRole('link', { name: /Spanish/ }).click()
  await expect(page.getByRole('heading', { name: 'El Partenón' })).toBeVisible()
  await expect(page).toHaveURL(/\?reader=1$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'El Partenón' })).toBeVisible()
})

test('homepage navigation, FAQ and free lesson work at phone and desktop widths', async ({ page }) => {
  await page.goto('/')
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    if (width <= 768) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'FAQ', exact: true }).click()
    await expect(page.locator('#faq')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.locator('footer .brand').click()
  }
  await page.locator('summary').first().press('Enter')
  await expect(page.locator('details p').first()).toBeVisible()
  const audit = await new AxeBuilder({ page }).analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await page.getByRole('link', { name: 'Try a free lesson' }).first().click()
  await expect(page.getByRole('heading', { name: 'El Partenón' })).toBeVisible()
})

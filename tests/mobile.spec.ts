import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } })

async function checkWidth(page: Page) {
  const overflow = await page.evaluate(() => {
    const windows = [document.documentElement, ...document.querySelectorAll('.dock, [role="dialog"]')]
    return windows.filter((node) => node.scrollWidth > node.clientWidth).map((node) => node.className)
  })
  expect(overflow).toEqual([])
}

test('small phone keeps word saving and practice controls in reach', async ({ page }) => {
  await page.goto('/?reader=1')
  const audio = page.getByRole('region', { name: 'Audio player' })
  await expect(audio).toBeInViewport({ ratio: 1 })
  await checkWidth(page)
  await page.getByRole('button', { name: 'Read now' }).tap()
  await expect(page.locator('[data-token-index="1"]')).toBeInViewport({ ratio: 1 })
  await page.getByRole('switch', { name: 'Phonetics' }).tap()
  await expect(page.locator('.phonetic').first()).toBeVisible()
  const word = page.locator('[data-token-index="1"]')
  await word.tap()
  const sheet = page.getByRole('dialog', { name: 'Word details' })
  const save = sheet.getByRole('button', { name: 'Save to dictionary' })
  await expect(save).toBeInViewport({ ratio: 1 })
  await checkWidth(page)
  await page.setViewportSize({ width: 812, height: 375 })
  await expect(save).toBeInViewport({ ratio: 1 })
  await checkWidth(page)
  const audit = await new AxeBuilder({ page }).include('.word-sheet').analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await save.tap()
  await expect(sheet.getByRole('button', { name: 'Saved to dictionary' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Close word details' }).tap()
  await expect(word).toBeFocused()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByRole('tab', { name: 'Practice' }).tap()
  await expect(page.getByRole('heading', { name: 'Comprehension' })).toBeInViewport()
  await page.locator('#writing').tap()
  await expect(audio).toBeHidden()
  await page.locator('#writing').blur()
  await expect(audio).toBeInViewport({ ratio: 1 })
  await checkWidth(page)
})

test('mobile menu dismisses on Escape and outside taps and supports a tablet transition', async ({
  page,
}) => {
  await page.goto('/?reader=1')
  const menu = page.locator('.masthead').getByRole('button', { name: 'Menu' })
  const panel = page.getByRole('dialog', { name: 'Navigation' })
  const sources = page.getByRole('button', { name: 'Sources', exact: true })
  await sources.tap()
  await expect(page.getByRole('button', { name: 'Swap source' })).toBeVisible()
  await checkWidth(page)
  await sources.tap()
  await expect(page.getByRole('button', { name: 'Swap source' })).toBeHidden()
  await menu.tap()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.tap()
  await page.touchscreen.tap(315, 150)
  await expect(panel).toBeHidden()
  await menu.tap()
  await panel.getByRole('button', { name: 'Dictionary' }).tap()
  await expect(panel).toBeHidden()
  await expect(page.getByRole('searchbox', { name: 'Search words' })).toBeVisible()
  await checkWidth(page)
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'History', exact: true }).tap()
  await page.locator('.archive-item').first().tap()
  await expect(page.getByRole('region', { name: 'Audio player' })).toBeInViewport()
  await checkWidth(page)
})

test('small phone shows each new track step from its heading', async ({ page }) => {
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: /Language tracks/ }).tap()
  await page.getByRole('button', { name: 'New track' }).tap()
  const dialog = page.getByRole('dialog')
  for (const title of ['Lay the foundation', 'Choose your path', 'Set your schedule']) {
    await expect(dialog.getByRole('heading', { name: title })).toBeInViewport({ ratio: 1 })
    await checkWidth(page)
    if (title !== 'Set your schedule') await dialog.getByRole('button', { name: 'Continue' }).tap()
  }
  await dialog.getByRole('button', { name: 'Back' }).tap()
  await expect(dialog.getByRole('heading', { name: 'Choose your path' })).toBeInViewport({ ratio: 1 })
})

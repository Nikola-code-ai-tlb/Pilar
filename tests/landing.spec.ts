import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('the sample follows the introduction immediately and benefits stay compact', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const landing = page.locator('.intro:not([inert] *)')
  await expect(landing.getByRole('region', { name: 'Free sample' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const links = await landing.locator('.hero-langs').boundingBox()
    const reader = await landing.locator('.reader-window').boundingBox()
    expect(reader!.y - (links!.y + links!.height)).toBeLessThanOrEqual(64)
    const cards = landing.locator('.benefit-card')
    await expect(cards).toHaveCount(3)
    for (const card of await cards.all()) {
      await expect(card.locator('.benefit-heading')).toBeVisible()
      await expect(card.locator('.benefit-quote')).toBeVisible()
      expect((await card.boundingBox())!.height).toBeLessThan(210)
    }
    await expect(landing.locator('h1')).toHaveCSS('animation-name', 'none')
    await expect(landing.locator('.reader-window')).toHaveCSS('animation-name', 'none')
    await expect(landing.getByRole('tabpanel')).toHaveCSS('animation-name', 'none')
  }
})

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

test('words saved in the preview carry over to the guest dictionary', async ({ page }) => {
  await page.goto('/')
  const sample = page.locator('.intro:not([inert] *)').getByRole('region', { name: 'Free sample' })
  const word = sample.getByRole('button', { name: 'techo', exact: true })
  await word.press('Enter')
  const definition = sample.getByRole('dialog', { name: 'Word definition' })
  await expect(definition).toContainText('roof')
  await definition.getByRole('button', { name: 'Save to dictionary' }).click()
  await expect(definition.getByRole('button', { name: 'Saved to dictionary' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(word).toBeFocused()
  await page.reload()
  await page.getByRole('banner').getByRole('link', { name: 'Dictionary' }).click()
  await expect(page.getByRole('heading', { name: 'Dictionary' })).toBeVisible()
  await expect(page.getByRole('button', { name: /techo/ })).toContainText('roof')
})

test('the preview supports keyboard seeking, larger text, translation and quiz feedback', async ({
  page,
}) => {
  await page.goto('/')
  const sample = page.locator('.intro:not([inert] *)').getByRole('region', { name: 'Free sample' })
  const progress = sample.getByRole('slider', { name: 'Audio progress' })
  await progress.press('ArrowRight')
  await expect(progress).toHaveAttribute('aria-valuetext', '0:01')
  const sentence = sample.locator('.sentence-text').first()
  const size = () => sentence.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const initial = await size()
  await sample.getByRole('button', { name: 'Toggle text size' }).click()
  await expect.poll(size).toBeGreaterThan(initial)
  await sample.getByRole('button', { name: 'Show English translation' }).click()
  await expect(sample.getByText(/The Parthenon is a temple in Athens/)).toBeVisible()
  await sample.getByRole('tab', { name: 'Practice' }).click()
  await sample.getByRole('button', { name: 'De madera' }).click()
  await expect(sample.getByRole('status')).toContainText('Try again')
  await sample.getByRole('button', { name: 'De mármol blanco' }).click()
  await expect(sample.getByRole('status')).toContainText('Correct.')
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

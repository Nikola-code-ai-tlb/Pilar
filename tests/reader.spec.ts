import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { lessons } from '../src/content'
import { wordPattern } from '../src/model'
import { starter } from '../src/starter'
import type { Track } from '../src/model'
test('every reading has a gloss, cloze and aligned sound for each occurrence', () => {
  const samples = ['es', 'fr', 'de', 'it'].map((target_lang) =>
    starter({ target_lang, id: 'sample' } as Track),
  )
  for (const l of [...lessons, ...samples]) {
    const tokens = l.paragraphs.flatMap((p) => p.text.match(wordPattern) ?? [])
    expect(l.words.map((w) => w.word_surface)).toEqual(tokens)
    expect(l.words.every((w) => w.cloze_sentence.replace('____', w.word_surface) === w.source_sentence)).toBe(
      true,
    )
    expect(l.words.some((w) => w.source_sentence === l.shadow)).toBe(true)
    expect(l.questions).toHaveLength(3)
    for (const a of Object.values(l.audio!)) {
      expect(a.starts).toHaveLength(tokens.length)
      expect(a.starts.every((v, i) => v >= 0 && v < a.duration && (i === 0 || a.starts[i - 1] < v))).toBe(
        true,
      )
    }
  }
})
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test.describe(String(width), () => {
    test.use({ viewport: { width, height } })
    test.beforeEach(async ({ page }) => {
      await page.goto('/?reader=1')
      await expect(page.getByRole('heading', { name: 'Афинский Акрополь' })).toBeVisible()
    })
    test('listen at both speeds, seek, loop, toggle phonetics, save and review a word', async ({ page }) => {
      const byName = (name: string) => page.getByRole('button', { name, exact: true })
      const active = page.locator('[data-token-index][data-active=true]')
      await expect(byName('Play')).toBeEnabled()
      await byName('Play').click()
      await expect.poll(async () => Number(await active.getAttribute('data-token-index'))).toBeGreaterThan(1)
      await page.locator('.rate button').first().click()
      await expect(byName('Pause')).toBeVisible()
      const seconds = Math.floor(lessons[13].audio!.slow.duration)
      const duration = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      await expect(page.locator('.timeline > span').last()).toHaveText(duration)
      await byName('Pause').click()
      const i = Number(await active.getAttribute('data-token-index'))
      await page.locator('.rate button').last().click()
      await expect(active).toHaveAttribute('data-token-index', String(i))
      await page.locator('.wave').click()
      const position = Number(await active.getAttribute('data-token-index'))
      expect(position).toBeGreaterThan(25)
      await byName('Loop sentence').click()
      await expect(byName('Loop sentence')).toHaveAttribute('aria-pressed', 'true')
      await byName('Next sentence').click()
      expect(Number(await active.getAttribute('data-token-index'))).toBeGreaterThan(position)
      await byName('Previous sentence').click()
      await page.getByRole('switch', { name: 'Phonetics' }).click()
      await expect(page.locator('.phonetic')).toHaveCount(3)
      await byName('Translation').click()
      await expect(page.locator('.translation')).toHaveCount(3)
      await byName('Play').click()
      await page.locator('[data-token-index="1"]').click()
      // The mobile word sheet hides the paused player from assistive technology.
      await expect(page.getByRole('button', { name: 'Play', exact: true, includeHidden: true })).toBeVisible()
      await expect(page.getByRole('dialog')).toContainText('центр')
      await byName('Save to dictionary').click()
      await expect(byName('Saved to dictionary')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(byName('Play')).toBeVisible()
      await page.reload()
      await expect(page.locator('[data-token-index="1"]')).toHaveAttribute('data-saved', 'true')
      if (width < 600) await byName('Menu').click()
      await byName('Dictionary').click()
      await page.getByLabel('Search words').fill('центре')
      await page.locator('.entry').first().click()
      await byName('Reveal word').click()
      await byName('learning').click()
      await expect(page.locator('.entry').first()).toContainText('learning')
    })
    test('scrub column and open an archived lesson', async ({ page }) => {
      if (width < 600) await page.locator('.mobile-progress').click()
      const drum = page.getByRole('option', { name: /^Drum 7,/ })
      await drum.hover()
      await expect(page.locator('.pilar-column-note').last()).toHaveAttribute('data-open', 'true')
      await drum.click()
      await expect(page.locator('h1')).toHaveText(lessons[6].title)
      await expect(page.locator('.play')).toBeEnabled()
      await page.getByText('Back to today').click()
      await expect(page.locator('h1')).toHaveText(lessons[13].title)
    })
    test('the dark mode switch stays compact in profile settings', async ({ page }) => {
      await page.getByRole('button', { name: 'Profile and settings' }).click()
      const theme = page.getByRole('switch', { name: 'Dark mode' })
      await expect(theme).toHaveCSS('width', '35px')
      await theme.press('Space')
      await expect(theme).toBeChecked()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(theme).toHaveCSS('width', '35px')
    })
    test('layout, contrast and accessible controls', async ({ page }) => {
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const audit = await new AxeBuilder({ page }).analyze()
      expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    })
  })
}
test('practice answers, slow shadowing, writing and history survive refresh', async ({ page }) => {
  await page.goto('/?reader=1')
  await page.getByRole('tab', { name: 'Practice' }).click()
  for (const [i, q] of lessons[13].questions.entries())
    await page.locator('.practice fieldset').nth(i).locator('button').nth(q.answer).click()
  await expect(page.getByText('3 / 3 correct')).toBeVisible()
  await page.locator('.practice .secondary').first().click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await page.getByText('I repeated this sentence').click()
  await page.locator('#writing').fill('Мой дом из камня.')
  await page.getByText('Complete lesson').click()
  await expect(page.getByText(/Drum 14 complete/)).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page.locator('.archive-item').first().click()
  await page.getByRole('tab', { name: 'Practice' }).click()
  await expect(page.locator('#writing')).toHaveValue('Мой дом из камня.')
  await expect(page.getByText('I repeated this sentence')).toHaveAttribute('aria-pressed', 'true')
})
test('a non-default variety requests a fresh local lesson and survives reload', async ({ page }) => {
  let requested: Track | undefined
  await page.route('**/__pilar/lesson', async (route) => {
    const { track } = route.request().postDataJSON()
    requested = track
    await route.fulfill({ json: { lesson: starter(track) } })
  })
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText('New track').click()
  const target = page.getByLabel('Target language')
  await expect(target.locator('option')).toHaveCount(5)
  await target.selectOption('es')
  const variety = page.getByLabel('Language variety')
  await expect(variety).toHaveValue('es-ES')
  await variety.selectOption('es-MX')
  await target.selectOption('fr')
  await expect(variety).toHaveValue('fr-FR')
  await target.selectOption('es')
  await expect(variety).toHaveValue('es-ES')
  await variety.selectOption('es-MX')
  const label = await variety.locator('option:checked').innerText()
  await page.getByText('Continue').click()
  await page.getByText('Continue').click()
  await expect(page.locator('.summary')).toContainText(label)
  await page.getByText('Start Drum 1').click()
  await expect(page.locator('h1')).toHaveText('El Partenón')
  expect(requested?.language_variant).toBe('es-MX')
  await page.reload()
  await page.getByRole('button', { name: 'Track details' }).click()
  await expect(page.getByRole('dialog')).toContainText(label)
})

test('new foundation, level mapping and track switching', async ({ page }) => {
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText('New track').click()
  await page.getByLabel('Target language').selectOption('es')
  await page.getByRole('button', { name: 'B1' }).click()
  await expect(page.getByText('ionic order', { exact: true })).toBeVisible()
  await page.getByText('Continue').click()
  await page.getByLabel('Goal horizon').fill('45')
  await page.getByText('Continue').click()
  await page.getByLabel('Daily delivery').fill('07:15')
  await page.getByText('Start Drum 1').click()
  await expect(page.getByRole('heading', { name: 'Drum 1 / 45' })).toBeVisible()
  await page.reload()
  await expect(page.locator('h1')).toHaveText('El Partenón')
  await expect(page.locator('.play')).toBeEnabled()
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText(/Russian · A2/).click()
  await expect(page.locator('h1')).toHaveText(lessons[13].title)
})

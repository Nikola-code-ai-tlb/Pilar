import { test, expect } from '@playwright/test'
import { sourceSamples } from '../src/content/sourceSamples'

const like = 'Show more lessons from this source'
const hide = "Don't use this source"
test.beforeEach(async ({ page }) => {
  await page.goto('/?reader=1')
  await expect(page.locator('.credit')).toContainText('Acropolis Museum')
})

test('prioritize, undo, hide, restore and persist topic preferences per track', async ({ page }) => {
  const credit = page.getByRole('group', { name: 'Lesson source' })
  const museum = page.getByRole('article', { name: 'Acropolis Museum' })
  await credit.getByTitle(like).click()
  await expect(museum).toContainText('Prioritized')
  await page.reload()
  await expect(credit.getByTitle(like)).toHaveAttribute('aria-pressed', 'true')
  await museum.getByTitle(hide).click()
  await expect(museum).toHaveCount(0)
  await expect(credit).toContainText('Restore')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(museum).toContainText('Prioritized')
  await credit.getByTitle(hide).click()
  await page.getByRole('button', { name: 'Topics' }).click()
  await page.getByRole('button', { name: 'Technology', exact: true }).click()
  await page.reload()
  await expect(museum).toHaveCount(0)
  await page.getByRole('button', { name: 'Topics (1)' }).click()
  await expect(page.getByRole('button', { name: 'Technology', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: 'Show hidden sources' }).click()
  await expect(museum).toContainText('Hidden')
  await museum.getByText('Restore').click()
  await expect(museum).toContainText('Active')
  await page.getByTitle('Profile and settings').click()
  const settings = page.getByRole('dialog')
  await settings.getByRole('article', { name: 'BBC News' }).getByTitle(like).click()
  await settings.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('article', { name: 'BBC News' })).toContainText('Prioritized')
})

test('swap within the day keeps prior lesson and dictionary context, audio and translations', async ({
  page,
}) => {
  const sample = sourceSamples.find((l) => l.connector_id === 'sciencedaily')!
  await page.locator('[data-token-index="0"]').click()
  await expect(page.locator('.sentence-meaning')).toContainText(
    'the ancient Acropolis stands on a high hill.',
  )
  await page.getByText('Save to dictionary').click()
  await expect(page.getByText('Saved to dictionary')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Read from ScienceDaily' }).click()
  await expect(page.locator('h1')).toHaveText(sample.title)
  await expect(page.locator('.credit a')).toHaveAttribute('href', sample.source_url)
  await page.reload()
  await expect(page.locator('h1')).toHaveText(sample.title)
  await expect(page.locator('.rail h2')).toContainText('14 / 60')
  await page.getByText('1.25×').click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const active = page.locator('[data-token-index][data-active=true]')
  await expect.poll(async () => Number(await active.getAttribute('data-token-index'))).toBeGreaterThan(1)
  await page.getByRole('button', { name: '0.75×', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '1.0×', exact: true }).click()
  await page.locator('[data-token-index="3"]').click()
  await expect(page.locator('.context')).toHaveText('tiny')
  await expect(page.locator('.sentence-meaning')).toContainText('What can a tiny crystal tell us?')
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Swap source' }).click()
  await expect(page.locator('h1')).not.toHaveText(sample.title)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page.locator('.archive-item').filter({ hasText: 'Афинский Акрополь' }).click()
  await expect(page.locator('[data-token-index="0"]')).toHaveAttribute('data-saved', 'true')
  await expect(page.getByText('Back to today')).toBeVisible()
})

test('custom article validation, text override, secondary translation and mobile layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: /Paste article URL/i }).click()
  await page.getByLabel('Public article URL').fill('http://127.0.0.1/')
  await page.getByText('Create lesson').click()
  await expect(page.getByRole('alert')).toContainText(/public article URL/)
  await page.getByRole('button', { name: 'Custom text' }).click()
  const snippet = 'An ancient crystal from Australia can tell us about the distant past.'
  await page.getByLabel('Article text').fill(snippet)
  await page.route('**/__pilar/lesson', async (route) => {
    const { track, options } = route.request().postDataJSON()
    expect(options.custom).toEqual({ text: snippet })
    expect(options.replace.day).toBe(14)
    const example = sourceSamples[0]
    const first = example.words[0].source_sentence
    const lesson = {
      ...example,
      track_id: track.id,
      id: 'pasted',
      source_url: '',
      connector_id: 'custom',
      connector_source: 'Pasted text',
      source_title: snippet,
      word_translations: { ...example.word_translations, fr: ['que'] },
      sentence_translations: {
        ...example.sentence_translations,
        fr: { [first]: 'Que peut nous dire un petit cristal ?' },
      },
    }
    await route.fulfill({ json: { lesson } })
  })
  await page.getByText('Create lesson').click()
  await expect(page.locator('.credit')).toContainText('Pasted text')
  await expect(page.locator('.credit a')).toHaveCount(0)
  await page.locator('[data-token-index="0"]').click()
  await page.getByLabel('Translation language').selectOption('fr')
  await expect(page.locator('.context')).toHaveText('que')
  await expect(page.locator('.sentence-meaning')).toContainText('Que peut nous dire un petit cristal ?')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('onboarding selects a first source without changing the sample track', async ({ page }) => {
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText('New track').click()
  await page.getByText('Continue').click()
  const form = page.getByRole('dialog')
  await form.getByRole('article', { name: 'BBC News' }).getByTitle(hide).click()
  await form.getByRole('button', { name: /Start with Project Gutenberg/ }).click()
  await form.getByText('Continue').click()
  await form.getByText('Start Drum 1').click()
  await expect(page.locator('.credit')).toContainText('Project Gutenberg')
  await expect(page.getByRole('article', { name: 'BBC News' })).toHaveCount(0)
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Белый кролик')
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText('History & Archaeology · Sample').click()
  await expect(page.getByRole('article', { name: 'BBC News' })).toContainText('Active')
})

test('sport filters surface matching publishers and the football sample opens offline', async ({ page }) => {
  const shelf = page.getByRole('region', { name: 'Reading sources' })
  await shelf.getByRole('button', { name: 'Topics' }).click()
  await shelf.getByRole('button', { name: 'Football', exact: true }).click()
  await expect(shelf.getByRole('article').first()).toContainText('BBC Sport')
  await expect(shelf.getByRole('article').nth(1)).toContainText('ESPN')
  await shelf.getByRole('button', { name: 'Read from BBC Sport' }).click()
  await expect(page.locator('.credit')).toContainText('BBC Sport')
  await expect(page.locator('h1')).toHaveText('Финал в Катаре')
  await expect(page.locator('.lesson-hero .accent')).toHaveText('Football')
  await page.reload()
  await shelf.getByRole('button', { name: 'Topics (1)' }).click()
  await shelf.getByRole('button', { name: 'Clear all' }).click()
  await shelf.getByRole('button', { name: 'US News', exact: true }).click()
  await expect(shelf.getByRole('article').first()).toContainText('Sky News')
})

test('custom text offers an example and enforces readable length before a request', async ({ page }) => {
  await page.getByRole('button', { name: /Paste article URL/i }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('4,096')
  await dialog.getByRole('button', { name: 'Custom text' }).click()
  const submit = dialog.getByText('Create lesson')
  const passage = dialog.getByLabel('Article text')
  await expect(submit).toBeDisabled()
  await dialog.getByRole('button', { name: 'Use this example' }).click()
  await expect(submit).toBeEnabled()
  for (const invalid of [
    'x'.repeat(50001),
    ' '.repeat(22),
    '1'.repeat(25),
    'a     short      phrase',
    'https://example.org/story',
  ]) {
    await passage.fill(invalid)
    await expect(submit).toBeDisabled()
  }
  await passage.fill('A'.repeat(20))
  await expect(submit).toBeEnabled()
})

test('learning path suggests a relevant goal and respects a personal one', async ({ page }) => {
  await page.getByRole('button', { name: /Language tracks/ }).click()
  await page.getByText('New track').click()
  await page.getByText('Continue').click()
  const dialog = page.getByRole('dialog')
  const path = dialog.getByLabel('Learning path')
  const goal = dialog.getByLabel('What will you be able to do?')
  await path.selectOption('Tennis')
  await expect(goal).toHaveValue(/Tennis/)
  await expect(dialog).toContainText('500 characters')
  await goal.fill('Read B1 business stories.')
  await path.selectOption('Business')
  await expect(goal).toHaveValue('Read B1 business stories.')
  await dialog.getByRole('button', { name: 'Topics (1)' }).click()
  await expect(dialog.getByRole('button', { name: 'Business', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

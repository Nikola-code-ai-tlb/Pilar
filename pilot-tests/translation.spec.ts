import { expect } from '@playwright/test'
import { lessons } from '../src/content'
import { test, jwt, track } from './connected'

test('a reader adds a language to a saved lesson and uses it for both article and word lookup', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const original = lessons[0]
  const first = original.words[0]
  const requests: string[] = []
  await page.route('**/api/translation', async (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe('Bearer ' + jwt)
    expect(request.postDataJSON()).toEqual({ lesson_id: original.id, language: 'es' })
    requests.push(request.url())
    const spanish = Object.fromEntries(original.words.map((w) => [w.source_sentence, 'Una frase.']))
    return route.fulfill({
      json: {
        sentence_translations: { es: spanish },
        word_translations: { es: original.words.map(() => 'significado') },
        title_translations: { es: 'Título en español' },
      },
    })
  })
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Translation', exact: true }).click()
  const picker = page.getByLabel('Add a translation')
  await expect(picker.locator('option[value="ru"]')).toHaveCount(0)
  await picker.selectOption('es')
  await page.getByRole('button', { name: 'Translate lesson' }).click()
  await expect(page.locator('.subtitle')).toHaveText('Título en español')
  await expect(page.locator('.translation').first()).toContainText('Una frase.')
  await page.getByLabel('Article language').selectOption('all')
  await page.locator('[data-token-index="0"]').click()
  await expect(page.getByRole('dialog')).toContainText(first.contextual_translation)
  await expect(page.getByRole('dialog')).toContainText('significado')
  expect(requests).toHaveLength(1)
})

test('a stored source copy is hidden and a comparison can be repaired without replacing the lesson', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const original = lessons[0]
  const mappings = Object.fromEntries(original.words.map((w) => [w.source_sentence, w.source_sentence]))
  const meanings = original.words.map(() => 'sens')
  const lesson = {
    ...original,
    track_id: track.id,
    sentence_translations: { fr: mappings },
    word_translations: { fr: meanings },
  }
  await page.route('**/api/state', (route) =>
    route.fulfill({ json: { tracks: [track], lessons: [lesson], history: [], dictionary: [] } }),
  )
  await page.route('**/api/translation', (route) => {
    expect(route.request().postDataJSON()).toEqual({ lesson_id: original.id, language: 'fr' })
    const corrected = Object.fromEntries(
      Object.keys(mappings).map((line) => [line, 'Une phrase en français.']),
    )
    return route.fulfill({
      json: { sentence_translations: { fr: corrected }, word_translations: { fr: meanings } },
    })
  })
  await page.goto('/?reader=1')
  await page.getByRole('button', { name: 'Translation', exact: true }).click()
  await page.getByLabel('Article language').selectOption('fr')
  await expect(page.locator('.translation small').first()).toBeVisible()
  const repair = page.getByRole('button', { name: /Repair translation/ })
  await repair.click()
  await expect(page.locator('.translation').first()).toContainText('Une phrase en français.')
  await expect(repair).toHaveCount(0)
  await expect(page.locator('.lesson-hero h1')).toContainText(original.title)
})

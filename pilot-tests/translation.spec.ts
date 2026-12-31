import { expect } from '@playwright/test'
import { lessons } from '../src/content'
import { test, jwt } from './connected'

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

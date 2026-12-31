import { expect } from '@playwright/test'
import { test, jwt } from './connected'
import { lessons } from '../src/content'

test('signed-in readers receive separate grades and can skip the AI on a retake', async ({ pilot, page }) => {
  pilot.account = 'existing'
  const reviews: boolean[] = []
  await page.route('**/api/history', (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ' + jwt)
    const { entry, review } = route.request().postDataJSON()
    reviews.push(review)
    expect(entry.review).toBeUndefined()
    if (review)
      entry.review = {
        reading: 'You placed the town by the sea.',
        writing: {
          task: 2,
          clarity: 2,
          grammar: 1,
          feedback: 'Use the prepositional case.',
          revision: 'В моём городе есть музей.',
        },
      }
    return route.fulfill({ json: { entry } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?reader=1')
  await page.getByRole('tab', { name: 'Practice' }).click()
  const answer = async () => {
    for (const [i, q] of lessons[0].questions.entries())
      await page.locator('.practice fieldset').nth(i).getByRole('button').nth(q.answer).click()
  }
  await answer()
  const toggle = page.getByRole('checkbox', { name: 'Grade my reading and writing with AI' })
  await expect(toggle).toBeChecked()
  await page.locator('#writing').fill('В мой город есть музей.')
  const submit = page.getByRole('button', { name: 'Complete lesson' })
  await submit.click()
  await expect(page.getByText('You placed the town by the sea.')).toBeVisible()
  await expect(page.getByText('Writing · 5 / 6')).toBeVisible()
  await expect(page.getByText('В моём городе есть музей.', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Practice again' }).click()
  await answer()
  await toggle.uncheck()
  await submit.click()
  await expect(page.getByText(/Drum 1 complete/)).toBeVisible()
  await expect(page.getByText('Writing · 5 / 6')).toHaveCount(0)
  expect(reviews).toEqual([true, false])
})

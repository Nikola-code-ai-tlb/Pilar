import { expect } from '@playwright/test'
import { test, track } from './connected'
import { lessons } from '../src/content'
import type { HistoryEntry } from '../src/model'

test('repeated quiz keys are balanced without changing saved answers or retake scoring', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const questions = lessons[0].questions.map((q) => ({
    ...q,
    options: [q.options[q.answer], ...q.options.filter((_, i) => i !== q.answer)],
    answer: 0,
  }))
  const lesson = { ...lessons[0], track_id: track.id, questions }
  let entry: HistoryEntry = {
    lesson_id: lesson.id,
    answers: [0, 1, 0],
    comprehension_score: 2,
    missed_grammar: [questions[1].concept],
    completed_at: '2026-12-10T12:00:00Z',
    shadowed: true,
    writing: '',
    review: { reading: 'Check the details in the second sentence.' },
  }
  await page.route('**/api/state*', (route) =>
    route.fulfill({ json: { tracks: [track], lessons: [lesson], dictionary: [], history: [entry] } }),
  )
  await page.route('**/api/history', (route) => {
    entry = route.request().postDataJSON().entry
    return route.fulfill({ json: { entry } })
  })
  await page.goto('/?reader=1')
  const practice = page.getByRole('tab', { name: 'Practice' })
  await practice.click()
  const options = page.locator('.practice .option')
  await expect(options.locator('span')).toHaveText(['A', 'B', 'C', 'A', 'B', 'C', 'A', 'B', 'C'])
  expect((await page.locator('.option[data-correct=true] span').allTextContents()).sort()).toEqual([
    'A',
    'B',
    'C',
  ])
  await expect(page.locator('.option[data-picked=true] bdi')).toHaveText(
    questions.map((q, i) => q.options[entry.answers[i]]),
  )
  await expect(page.locator('.practice-review')).toContainText('Reading · 2 / 3')
  const order = await options.locator('bdi').allTextContents()
  await page.getByRole('button', { name: 'Practice again' }).click()
  for (const [i, q] of questions.entries()) {
    await page.locator('.practice fieldset').nth(i).getByText(q.options[q.answer], { exact: true }).click()
  }
  await page.getByRole('checkbox', { name: 'Grade my reading and writing with AI' }).uncheck()
  await page.getByRole('button', { name: 'Complete lesson' }).click()
  await expect(page.getByText(/Drum 1 complete/)).toBeVisible()
  expect(entry.answers).toEqual([0, 0, 0])
  expect(entry.comprehension_score).toBe(3)
  await page.reload()
  await practice.click()
  await expect(options.locator('bdi')).toHaveText(order)
  await expect(page.locator('.option[data-picked=true] bdi')).toHaveText(questions.map((q) => q.options[0]))
})

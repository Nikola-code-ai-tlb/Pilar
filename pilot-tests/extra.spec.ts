import { expect } from '@playwright/test'
import { lessons } from '../src/content'
import { test, track } from './connected'

test('closing a pending extra lesson keeps progress visible and prevents a second charge', async ({
  page,
  pilot,
}) => {
  pilot.account = 'existing'
  const lesson = { ...lessons[0], track_id: track.id, id: 'bonus', extra: true, superseded: true }
  let finish!: () => void
  const ready = new Promise<void>((resolve) => (finish = resolve))
  let requests = 0
  await page.route('**/api/extra', async (route) => {
    requests++
    await ready
    await route.fulfill({ json: { lesson } })
  })
  await page.goto('/?reader=1')
  const request = page.getByRole('button', { name: 'Extra lesson', exact: true })
  await request.click()
  await page.getByRole('button', { name: 'Create extra lesson' }).click()
  await expect.poll(() => requests).toBe(1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('status').filter({ hasText: 'Preparing lesson' })).toBeVisible()
  await request.click()
  await expect(page.getByRole('dialog')).toContainText('Preparing lesson')
  finish()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Your extra lesson is ready in History.')).toBeVisible()
  expect(requests).toBe(1)
})

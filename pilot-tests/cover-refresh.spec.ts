import { expect } from '@playwright/test'
import { test, track } from './connected'
import { lessons } from '../src/content'

test('an open reader picks up a reviewed background illustration on its next visible poll', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const lesson = { ...lessons[0], track_id: track.id }
  await page.clock.install()
  let approved = false
  const polls: string[] = []
  await page.route('**/api/state*', (route) => {
    const search = new URL(route.request().url()).search
    if (search) polls.push(search)
    if (search && (!approved || !search.includes('ifCovers'))) return route.fulfill({ status: 204 })
    return route.fulfill({
      json: {
        tracks: [track],
        lessons: [approved ? { ...lesson, artwork: 'subject' } : lesson],
        history: [],
        dictionary: [],
      },
    })
  })
  await page.route('**/api/artwork/' + lesson.id + '*', (route) =>
    route.fulfill({ path: 'public/heroes/nessebar.webp', contentType: 'image/webp' }),
  )
  await page.goto('/?reader=1')
  const art = page.locator('.lesson-hero img.engraving')
  await expect(art).toHaveAttribute('data-art', 'nessebar')
  await page.clock.fastForward(60000)
  await expect.poll(() => polls.length).toBe(1)
  await expect(art).toHaveAttribute('data-art', 'nessebar')
  approved = true
  await page.clock.fastForward(60000)
  await expect(art).toHaveAttribute('data-art', 'subject')
  await page.clock.fastForward(60000)
  await expect
    .poll(() => polls)
    .toEqual(['?ifLessons=1&ifCovers=0', '?ifLessons=1&ifCovers=0', '?ifLessons=1'])
})

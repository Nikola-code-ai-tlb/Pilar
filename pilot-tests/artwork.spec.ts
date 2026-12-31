import { expect } from '@playwright/test'
import { test, track, jwt } from './connected'
import { lessons } from '../src/content'

test('only signed-in cover requests use account artwork and an unavailable image restores local art', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const lesson = { ...lessons[0], track_id: track.id, artwork: 'publisher' }
  await page.route('**/api/state', (route) =>
    route.fulfill({
      json: { tracks: [track], lessons: [lesson], history: [], dictionary: [] },
    }),
  )
  let missing = false
  await page.route('**/api/artwork/' + lesson.id, (route) => {
    expect(route.request().headers().authorization).toBe('Bearer ' + jwt)
    return missing
      ? route.fulfill({ status: 404 })
      : route.fulfill({ path: 'public/heroes/football.webp', contentType: 'image/webp' })
  })
  const image = page.locator('.lesson-hero img.engraving')
  await page.goto('/?reader=1')
  await expect(image).toHaveAttribute('data-art', 'publisher')
  await expect(image).toHaveAttribute('src', /^blob:/)
  await image.evaluate((img: HTMLImageElement) => img.decode())
  await expect(image).toHaveCSS('mask-image', 'none')
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
  await expect(image).toHaveCSS('mix-blend-mode', 'normal')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(image).toBeVisible()
  missing = true
  const unavailable = page.waitForResponse((response) => response.url().endsWith('/api/artwork/' + lesson.id))
  await page.reload()
  expect((await unavailable).status()).toBe(404)
  await expect(image).toHaveAttribute('src', '/heroes/nessebar.webp')
})

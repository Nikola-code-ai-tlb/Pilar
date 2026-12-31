import { expect, type Page } from '@playwright/test'
import { test, track, jwt } from './connected'
import { lessons } from '../src/content'
import type { Lesson } from '../src/model'

async function mockCover(page: Page, artwork: Lesson['artwork']) {
  const lesson = { ...lessons[0], track_id: track.id, artwork }
  await page.route('**/api/state', (route) =>
    route.fulfill({
      json: { tracks: [track], lessons: [lesson], history: [], dictionary: [] },
    }),
  )
  return '/api/artwork/' + lesson.id
}

for (const kind of ['reference', 'subject', 'generated'] as const)
  test(`${kind} illustrations use the signed-in reader's paper and ink at both sizes`, async ({
    pilot,
    page,
  }) => {
    pilot.account = 'existing'
    const path = await mockCover(page, kind)
    await page.route('**' + path + '*', (route) => {
      const request = route.request()
      expect(request.headers().authorization).toBe('Bearer ' + jwt)
      expect(new URL(request.url()).search).toBe(kind === 'generated' ? '' : '?v=2-' + kind)
      return route.fulfill({ path: 'public/heroes/nessebar.webp', contentType: 'image/webp' })
    })
    const image = page.locator('.lesson-hero img.engraving')
    await page.goto('/?reader=1')
    await expect(image).toHaveAttribute('data-art', kind)
    await expect(image).toHaveAttribute('src', /^blob:/)
    await expect(image).toHaveAttribute('title', 'AI illustration')
    await image.evaluate((img: HTMLImageElement) => img.decode())
    await expect(image).toHaveCSS('mix-blend-mode', 'multiply')
    await expect(image).toHaveCSS('filter', /cover-ink/)
    await expect(image).toHaveCSS('object-fit', 'contain')
    await page.getByRole('button', { name: 'Dark mode', exact: true }).click()
    await expect(image).toHaveCSS('mix-blend-mode', 'screen')
    await expect(image).toHaveCSS('filter', /cover-ink-dark/)
    await expect(image).not.toHaveCSS('filter', /invert/)
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(image).toBeVisible()
      await expect(image).toHaveCSS('mask-image', /linear-gradient/)
      await expect(image).toHaveCSS('object-fit', 'contain')
      const picture = (await image.boundingBox())!
      const heading = (await page.locator('.lesson-hero h1').boundingBox())!
      expect(picture.x).toBeGreaterThanOrEqual(heading.x + heading.width - 1)
      expect(picture.x + picture.width).toBeLessThanOrEqual(width)
    }
  })

test('a legacy publisher photograph stays private while its engraving is pending', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  await mockCover(page, 'publisher')
  // Any request for an unmocked cover fails the connected fixture.
  await page.goto('/?reader=1')
  const image = page.locator('.lesson-hero img.engraving')
  await expect(image).toHaveAttribute('src', '/heroes/nessebar.webp')
  await image.evaluate((img: HTMLImageElement) => img.decode())
  await expect(image).toHaveAttribute('data-art', 'nessebar')
})

test('an unavailable or undecodable illustration restores the matching local engraving', async ({
  pilot,
  page,
}) => {
  pilot.account = 'existing'
  const path = await mockCover(page, 'subject')
  let missing = true
  await page.route('**' + path + '*', (route) =>
    missing ? route.fulfill({ status: 404 }) : route.fulfill({ body: 'invalid', contentType: 'image/webp' }),
  )
  const image = page.locator('.lesson-hero img.engraving')
  const unavailable = page.waitForResponse((response) => new URL(response.url()).pathname === path)
  await page.goto('/?reader=1')
  expect((await unavailable).status()).toBe(404)
  await expect(image).toHaveAttribute('src', '/heroes/nessebar.webp')
  missing = false
  await page.addInitScript(() => {
    document.addEventListener(
      'error',
      (event) => {
        if (event.target instanceof HTMLImageElement && event.target.src.startsWith('blob:'))
          document.body.dataset.brokenCover = 'true'
      },
      true,
    )
  })
  await page.reload()
  await expect(page.locator('body')).toHaveAttribute('data-broken-cover', 'true')
  await expect(image).toHaveAttribute('src', '/heroes/nessebar.webp')
})

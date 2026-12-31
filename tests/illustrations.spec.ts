import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { lessonHero } from '../src/illustrations'
import { lessons } from '../src/content'
import { sourceSamples } from '../src/content/sourceSamples'
import { topics } from '../src/model'

const original = { title: 'Афинский Акрополь', topic: 'History & Archaeology', image: '/heroes/history.webp' }
const science = { title: 'Тайна кристаллов', topic: 'Science & Nature', image: '/heroes/crystals.webp' }
const technology = { title: 'Новые жесты', topic: 'Technology', image: '/heroes/gestures.webp' }
const literature = { title: 'Белый кролик', topic: 'Literature', image: '/heroes/rabbit.webp' }

test('every category has a distinct local engraving and a matching heading', () => {
  const track = { path_topic: 'History & Archaeology' }
  const illustrations = topics.map((source_topic) => {
    const hero = lessonHero({ source_topic }, track)
    expect(hero.category).toBe(source_topic)
    expect(existsSync('public' + hero.src)).toBe(true)
    return hero.src
  })
  const custom = lessonHero({ connector_id: 'custom' }, track)
  expect(custom.src).toBe('/heroes/custom.webp')
  expect(existsSync('public' + custom.src)).toBe(true)
  expect(new Set([...illustrations, custom.src]).size).toBe(topics.length + 1)
  expect(lessonHero({}, { path_topic: 'Geography' }).src).toBe('/heroes/geography.webp')
  expect(lessonHero({ connector_id: 'custom', source_topic: 'World News' }, track).src).toBe(
    '/heroes/news.webp',
  )
})

test('bundled stories have distinct subject art, including the history archive', () => {
  const pictures = [...lessons, ...sourceSamples].map((lesson) => {
    const hero = lessonHero(lesson, { path_topic: 'History & Archaeology' })
    expect(existsSync('public' + hero.src)).toBe(true)
    return hero.src
  })
  expect(new Set(pictures).size).toBe(pictures.length)
})

for (const width of [1440, 390])
  test('noun engravings follow lookup, dictionary and reveal at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/?reader=1')
    await page.getByRole('button', { name: 'колонны', exact: true }).click()
    const art = page.locator('.word-body [data-noun="column"]')
    await expect(art).toBeVisible()
    await expect(art).toHaveCSS('background-image', /noun-bank\.webp/)
    await page.getByRole('button', { name: 'Save to dictionary', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Saved to dictionary' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'стоит', exact: true }).click()
    await expect(page.locator('.word-body .noun-art')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.reload()
    if (width < 600) await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page.getByRole('button', { name: 'Dictionary', exact: true }).click()
    const entry = page.locator('.entry').first()
    await expect(entry.locator('[data-noun="column"]')).toBeVisible()
    await entry.click()
    const revealed = page.getByRole('dialog').locator('[data-noun="column"]')
    await expect(revealed).toHaveCount(0)
    await page.getByRole('button', { name: 'Reveal word' }).click()
    await expect(revealed).toBeVisible()
  })

test('lesson illustration follows source swaps, reload and earlier editions in History', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const hero = page.locator('.lesson-hero')
  const engraving = hero.locator('img.engraving')
  const shelf = page.getByRole('region', { name: 'Reading sources' })

  async function expectHero({ title, topic, image }: typeof original) {
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(hero.locator('.meta .accent')).toHaveText(topic)
    await expect(engraving).toHaveCount(1)
    await expect(engraving).toBeVisible()
    await expect(engraving).toHaveAttribute('src', image)
    const decoded = await engraving.evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      return { path: new URL(img.currentSrc).pathname, width: img.naturalWidth }
    })
    expect(decoded.path).toBe(image)
    expect(decoded.width).toBeGreaterThan(0)
  }

  await page.goto('/?reader=1')
  await expectHero(original)
  for (const [publisher, lesson] of [
    ['ScienceDaily', science],
    ['BBC News', technology],
    ['Project Gutenberg', literature],
  ] as const) {
    await test.step(`Read from ${publisher}`, async () => {
      await shelf.getByRole('button', { name: 'Read from ' + publisher }).click()
      await expectHero(lesson)
    })
  }

  await page.reload()
  await expectHero(literature)
  for (const lesson of [science, original]) {
    await page.getByRole('button', { name: 'History', exact: true }).click()
    const edition = page.locator('.archive-item').filter({ hasText: lesson.title })
    await expect(edition).toContainText('Earlier version')
    await edition.click()
    await expectHero(lesson)
  }
  await page.getByRole('button', { name: 'Back to today' }).click()
  await expectHero(literature)
})

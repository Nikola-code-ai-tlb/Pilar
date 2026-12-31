import { expect, test, type Page } from '@playwright/test'
import type { Library, Track } from '../src/model'
import { starter } from '../src/starter'

test('guest notes explain a compound in German even without a generated lesson', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?sample=de')
  await page.getByRole('tab', { name: /notes/i }).click()
  const guide = page.getByRole('region', { name: 'German grammar' })
  await expect(guide).toContainText('der Handschuh')
  await expect(guide).toContainText('glove')
  await expect(guide.locator('[lang="de"]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

// Keep real browser playback, but use predictable word times and a local fixture instead
// of requesting a lesson or charging a speech service for each language.
async function lesson(page: Page, code: string, text: string, words: string[], readings: string[] = []) {
  const track: Track = {
    id: 'profile-test',
    target_lang: code,
    baseline_cefr: 'A1',
    known_langs: ['en'],
    path_topic: 'History & Archaeology',
    goal_spec: 'Read a short passage',
    total_goal_days: 1,
    architectural_order: 'doric',
    cron_schedule: { minutes: 5, timezone: 'UTC', time: '12:00' },
  }
  const reading = structuredClone(starter({ ...track, target_lang: 'es' }))
  reading.title = text
  reading.paragraphs = [{ text, translation: 'A short reading.' }]
  reading.words = words.map((surface, i) => ({
    word_surface: surface,
    reading: readings[i],
    lemma: surface,
    literal_translation: 'Literal ' + i,
    contextual_translation: 'Meaning ' + i,
    morphology_note: 'Grammar for ' + i,
    source_sentence: text,
    cloze_sentence: text.replace(surface, '____'),
  }))
  reading.shadow = text
  reading.questions[0].question = text
  reading.questions[0].options[0] = words[0]
  for (const file of Object.values(reading.audio!)) {
    file.starts = words.map((_, i) => (i * file.duration) / words.length)
  }
  const data: Library = { tracks: [track], lessons: [reading], history: [], dictionary: [] }
  await page.addInitScript((library) => {
    if (!localStorage.getItem('pilar.v1')) {
      localStorage.setItem('pilar.v1', JSON.stringify({ ...library, dates: {} }))
    }
  }, data)
  await page.goto('/?reader=1')
  await expect(page.locator('.paragraph p')).toHaveAttribute('lang', new RegExp('^' + code))
}

test('Chinese keeps dictionary, audio and pinyin aligned when switching scripts', async ({ page }) => {
  await lesson(page, 'zh', '我爱读书。', ['我', '爱', '读书'], ['wǒ', 'ài', 'dú shū'])
  const tokens = page.locator('[data-token-index]')
  await expect(tokens).toHaveCount(3)
  await expect(page.locator('.paragraph p')).toHaveText('我爱读书。')
  await page.getByRole('button', { name: 'Traditional', exact: true }).click()
  await expect(page.locator('.paragraph p')).toHaveText('我愛讀書。')
  await page.getByRole('switch', { name: 'Pinyin' }).click()
  await expect(tokens.nth(2).locator('rt')).toHaveText('dú shū')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(tokens.first()).toHaveAttribute('data-active', 'true')
  await tokens.nth(2).click()
  const popup = page.getByRole('dialog', { name: 'Word details' })
  await expect(popup.getByRole('heading')).toHaveText('讀書')
  await expect(popup).toContainText('Meaning 2')
  await expect(popup).toContainText('Grammar for 2')
  await expect(popup).toContainText('dú shū')
  await popup.getByRole('button', { name: 'Save to dictionary' }).click()
  await expect(popup).toContainText('Saved to dictionary')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('.hero-copy h1')).toHaveText('我愛讀書。')
  await expect(tokens.nth(2).locator('rt')).toHaveText('dú shū')
  await expect(tokens.nth(2)).toHaveAttribute('data-saved', 'true')
  await page.getByRole('button', { name: 'Dictionary', exact: true }).click()
  for (const query of ['读书', '讀書', 'dú shū', 'du shu']) {
    await page.getByLabel('Search words').fill(query)
    await expect(page.locator('.entry b')).toHaveText('讀書')
  }
})

test('Serbian Latin display follows the reader into practice and back', async ({ page }) => {
  await lesson(page, 'sr', 'Људи читају.', ['Људи', 'читају'])
  await page.getByRole('button', { name: 'Latin', exact: true }).click()
  await expect(page.locator('.paragraph p')).toHaveText('Ljudi čitaju.')
  await page.getByRole('tab', { name: 'Practice' }).click()
  await expect(page.locator('blockquote')).toHaveText('Ljudi čitaju.')
  await expect(page.locator('legend').first()).toContainText('Ljudi čitaju.')
  await page.getByRole('tab', { name: 'Reading' }).click()
  await page.getByRole('button', { name: 'Cyrillic', exact: true }).click()
  await expect(page.locator('.paragraph p')).toHaveText('Људи читају.')
})

test('Japanese furigana appears over kanji while kana stays inline on small screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await lesson(page, 'ja', '本を読みます。', ['本', 'を', '読み', 'ます'], ['ほん', 'を', 'よみ', 'ます'])
  await page.getByRole('switch', { name: 'Furigana' }).click()
  await expect(page.locator('.paragraph rt')).toHaveText(['ほん', 'よみ'])
  await expect(page.locator('[data-token-index]')).toHaveCount(4)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

for (const [code, word, reading, name] of [
  ['ar', 'كتب', 'كَتَبَ', 'Vowel marks'],
  ['ru', 'вода', 'вода́', 'Stress marks'],
  ['uk', 'Україна', 'Украї́на', 'Stress marks'],
]) {
  test(code + ' ' + name + ' are optional and saved per language', async ({ page }) => {
    await lesson(page, code, word + '.', [word], [reading])
    if (code === 'ar') await expect(page.locator('.paragraph p')).toHaveCSS('direction', 'rtl')
    const toggle = page.getByRole('switch', { name, exact: true })
    await expect(page.locator('[data-token-index]')).toHaveText(word)
    await toggle.click()
    await expect(page.locator('[data-token-index]')).toHaveText(reading)
    await page.reload()
    await expect(toggle).toBeChecked()
    await toggle.click()
    await expect(page.locator('[data-token-index]')).toHaveText(word)
  })
}

test('older lessons have no unavailable pronunciation controls', async ({ page }) => {
  await lesson(page, 'ja', '雨が降る。', ['雨が降る'])
  await expect(page.getByRole('switch', { name: 'Furigana' })).toHaveCount(0)
  await expect(page.locator('[data-token-index]')).toHaveText('雨が降る')
})

test('the guest Russian sample shows stress without changing lookup positions', async ({ page }) => {
  await page.goto('/?reader=1')
  const centre = page.locator('[data-token-index="1"]')
  await expect(centre).toHaveText('центре')
  await page.getByRole('switch', { name: 'Stress marks' }).click()
  await expect(centre).toHaveText('це́нтре')
  await centre.press('Enter')
  const popup = page.getByRole('dialog', { name: 'Word details' })
  await expect(popup.getByRole('heading')).toHaveText('це́нтре')
  await expect(popup).toContainText('in the centre')
})

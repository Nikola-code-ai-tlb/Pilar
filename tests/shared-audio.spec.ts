import { test, expect } from '@playwright/test'
import starters from '../src/content/starters.json' with { type: 'json' }
import { starter, refreshStarterAudio } from '../src/starter'
import type { Library, Track } from '../src/model'

const spanish = starters.es
const sampleFiles = [...new Set([spanish.native.url, spanish.slow.url])].sort()

test('returning sample readers keep their progress when public audio changes', () => {
  for (const code of Object.keys(starters) as Array<keyof typeof starters>) {
    const original = starter({ target_lang: code, id: 'sample-' + code } as Track)
    const old = structuredClone(original)
    old.audio!.native.url = '/audio/' + code + '-native.wav'
    old.audio!.slow.url = '/audio/' + code + '-slow.wav'
    const updated = refreshStarterAudio(old)
    expect(updated.id).toBe(original.id)
    expect(updated.audio).toEqual(original.audio)
    expect(updated.words).toBe(old.words)
    expect(refreshStarterAudio(updated)).toBe(updated)
    old.paragraphs[0].text += ' Additional text.'
    expect(refreshStarterAudio(old)).toBe(old)
  }
})

test('returning guests get current sample comparisons even when audio is already up to date', () => {
  for (const code of Object.keys(starters)) {
    const current = starter({ target_lang: code, id: 'sample-' + code } as Track)
    const old = structuredClone(current)
    old.date = '2025-01-15'
    old.superseded = true
    delete old.title_translations
    delete old.word_translations
    delete old.sentence_translations
    const updated = refreshStarterAudio(old)
    expect(updated).toEqual({ ...current, date: old.date, superseded: true })
    expect(updated.audio).toBe(old.audio)
    expect(updated.words).toBe(old.words)
    expect(refreshStarterAudio(updated)).toBe(updated)
  }
})

test('repairing a sample preserves extra languages, custom audio and unrelated readings', () => {
  const current = starter({ target_lang: 'es', id: 'sample-es' } as Track)
  const old = structuredClone(current)
  const sentence = old.words[0].source_sentence
  old.audio!.native.url = '/audio/another-narration.wav'
  old.sentence_translations = {
    fr: { [sentence]: sentence },
    de: { [sentence]: 'Der Parthenon ist ein Tempel in Athen.' },
  }
  old.title_translations = { de: 'Der Parthenon' }
  old.word_translations = { de: ['der'] }
  const updated = refreshStarterAudio(old)
  expect(updated.audio).toBe(old.audio)
  expect(updated.sentence_translations).toEqual({
    ...old.sentence_translations,
    ...current.sentence_translations,
  })
  expect(updated.title_translations).toEqual({ ...old.title_translations, ...current.title_translations })
  expect(updated.word_translations).toEqual({ ...old.word_translations, ...current.word_translations })
  const custom = { ...old, connector_id: 'custom' as const }
  expect(refreshStarterAudio(custom)).toBe(custom)
  const otherTrack = { ...old, track_id: 'personal-es' }
  expect(refreshStarterAudio(otherTrack)).toBe(otherTrack)
  old.words.reverse()
  expect(refreshStarterAudio(old)).toBe(old)
})

for (const scenario of ['no waveform decoder', 'unsupported blob media']) {
  test('public samples play at both speeds with ' + scenario, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript((mode) => {
      if (mode === 'no waveform decoder') {
        Object.defineProperty(window, 'OfflineAudioContext', { value: undefined })
        return
      }
      // Simulate a media engine that cannot decode blob URLs.
      const original = URL.createObjectURL
      URL.createObjectURL = (object) =>
        object instanceof Blob && object.type.startsWith('audio/')
          ? original(new Blob(['unsupported'], { type: 'audio/wav' }))
          : original(object)
    }, scenario)
    await page.goto('/?sample=es')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await expect(button('Play')).toBeEnabled()
    if (scenario === 'unsupported blob media') {
      await expect
        .poll(() =>
          page.evaluate(() => {
            const streams = performance
              .getEntriesByType('resource')
              .filter((e) => e instanceof PerformanceResourceTiming && e.initiatorType === 'audio')
              .map((e) => new URL(e.name).pathname)
              .filter((path) => path.startsWith('/audio/'))
            return [...new Set(streams)].sort()
          }),
        )
        .toEqual(sampleFiles)
    }
    for (const speed of ['1.0×', '0.75×']) {
      await button(speed).click()
      await button('Play').click()
      await expect
        .poll(async () => Number(await page.getByRole('slider').getAttribute('aria-valuenow')))
        .toBeGreaterThan(0.1)
      await button('Pause').click()
      await expect(page.locator('.audio-error')).toHaveCount(0)
    }
  })
}

test('one narration keeps its pitch and word positions across all three speeds', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/?sample=es')
  await expect(button('Play')).toBeEnabled()
  const credit = page.getByText('Narration by elevenlabs.io', { exact: true })
  await expect(credit).toHaveCount(0)
  // For older two-file bundles, simulate a shared recording. Test shared bundles as shipped.
  if (sampleFiles.length > 1) {
    await page.evaluate(() => {
      const library: Library = JSON.parse(localStorage.getItem('pilar.v1')!)
      const audio = library.lessons.find((l) => l.track_id === 'sample-es')!.audio!
      audio.slow = { ...audio.native, playbackRate: 0.75 }
      localStorage.setItem('pilar.v1', JSON.stringify(library))
    })
  }
  const requests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/audio/')) requests.push(path)
  })
  await page.addInitScript(() => {
    // Expose the real, normally detached browser players for inspection.
    window.Audio = new Proxy(window.Audio, {
      construct(Audio, [url]) {
        const player = new Audio(url)
        player.preservesPitch = false
        document.body.append(player)
        return player
      },
    })
  })
  await page.reload()
  await expect(button('Play')).toBeEnabled()
  await expect(credit).toHaveCount(0)
  expect(requests).toEqual([spanish.native.url])
  const player = page.locator('audio')
  await expect(player).toHaveCount(1)
  await button('0.75×').click()
  await button('Next sentence').click()
  const active = page.locator('[data-token-index][data-active=true]')
  await expect(active).toHaveText('Hasta')
  await button('Play').click()
  await expect(player).toHaveJSProperty('playbackRate', 0.75)
  await expect(player).toHaveJSProperty('preservesPitch', true)
  await expect.poll(async () => Number(await active.getAttribute('data-token-index'))).toBeGreaterThan(7)
  await button('Pause').click()
  const index = await active.getAttribute('data-token-index')
  await button('1.25×').click()
  await expect(active).toHaveAttribute('data-token-index', index!)
  await button('Play').click()
  await expect(player).toHaveJSProperty('playbackRate', 1.25)
  await button('1.0×').click()
  await expect(player).toHaveJSProperty('playbackRate', 1)
  await expect(player).toHaveJSProperty('paused', false)
  await page.getByRole('tab', { name: 'Practice' }).click()
  await page.locator('.practice').getByRole('button', { name: '0.75×' }).click()
  await expect(player).toHaveJSProperty('playbackRate', 0.75)
  await expect(player).toHaveJSProperty('paused', true)
  await expect(player).toHaveJSProperty('currentTime', 0)
})

// Isolated, in-process Playwright MCP verification of the two target frames.
import { createConnection } from '@playwright/mcp'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { chromium } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
const outputDir = resolve('tmp/inspection')
await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext()
const server = await createConnection(
  { outputDir, timeouts: { action: 30000, navigation: 60000 } },
  async () => context,
)
const client = new Client({ name: 'pilar-inspector', version: '1.0' })
const [cx, sx] = InMemoryTransport.createLinkedPair()
await server.connect(sx)
await client.connect(cx)
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args })
  const text = result.content
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n')
  if (result.isError || text.includes('### Error')) throw Error(name + ' ' + text.slice(0, 1600))
  return text
}
try {
  await call('browser_navigate', { url: 'http://127.0.0.1:5173/?reader=1' })
  await call('browser_wait_for', { text: 'The Acropolis of Athens' })
  const [page] = context.pages()
  await page.waitForLoadState('networkidle')
  await page.locator('.engraving').evaluate((image) => image.decode())
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await call('browser_resize', { width, height })
    await page.evaluate(
      () =>
        new Promise((done) =>
          window.requestAnimationFrame(() => window.requestAnimationFrame(() => done(null))),
        ),
    )
    const snap = await call('browser_snapshot')
    if (!snap.includes('Акрополь')) throw Error('Lesson missing')
    console.log(
      width,
      await call('browser_take_screenshot', {
        type: 'png',
        filename: resolve(outputDir, 'pilar-' + width + '.png'),
      }),
    )
  }
  console.log(await call('browser_console_messages', { level: 'warning' }))
} finally {
  await client.close()
  await server.close()
  await browser.close()
}

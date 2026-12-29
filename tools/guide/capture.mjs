// The glossary compares real passes at exactly the same simulation time.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'tools/guide/images'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1024, height: 610 } })
await page.routeWebSocket(/.*/, () => {})
try {
  await page.goto((process.env.BASE || 'http://127.0.0.1:5363/') + '?test&lab=scene#leap')
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'leap')
  await page.keyboard.press('m')
  await page.keyboard.press('Space')
  await page.evaluate(() => advanceTime(1460))
  for (const id of ['scene', 'depth', 'normals', 'ao', 'bloom', 'light']) {
    await page.selectOption('#inspection', id)
    const data = await page.evaluate(() => {
      advanceTime(0)
      return document.querySelector('#world').toDataURL('image/webp', 0.86).split(',')[1]
    })
    writeFileSync(dir + '/' + id + '.webp', Buffer.from(data, 'base64'))
  }
} finally {
  await browser.close()
}

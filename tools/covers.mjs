// Capture the playable camera after real inputs. Keep the HUD out of the chapter thumbnails.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const url = process.env.BASE || 'http://127.0.0.1:5363/'
const folder = process.env.SAVE || 'src/art'
mkdirSync(folder, { recursive: true })
const width = 960,
  height = 1120
const page = await browser.newPage({ viewport: { width, height } })
await page.routeWebSocket(/.*/, () => {})
page.on('pageerror', console.error)
const state = (ms) =>
  page.evaluate((ms) => {
    window.advanceTime(ms)
    return JSON.parse(render_game_to_text())
  }, ms)
async function capture(name) {
  const data = await page.evaluate(() => document.getElementById('world').toDataURL('image/webp', 0.94).split(',')[1])
  writeFileSync(folder + '/' + name + '.webp', Buffer.from(data, 'base64'))
  console.log(name, data.length)
}
try {
  for (const game of process.argv.length > 2 ? process.argv.slice(2) : ['bow', 'leap', 'setu']) {
    await page.goto(url + '?test#' + game)
    await page.waitForFunction(
      (game) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === game,
      game,
      { timeout: 45000 },
    )
    if (!(await state(75)).muted) await page.keyboard.press('m')
    if (game === 'bow') {
      await state(400)
      if (process.env.SHEET) await capture('bow-start')
      await page.keyboard.down('Space')
      const draw = await state(997)
      assert.equal(draw.framing, 'side')
      assert.equal(draw.charge, 1)
      assert.equal(draw.lock, 1)
      await capture('bow')
      await page.keyboard.up('Space')
      if (process.env.SHEET) {
        await state(330)
        await capture('bow-arrow')
        const strike = await state(1120)
        assert.equal(strike.lastImpact.kind, 'strike')
        await capture('bow-impact')
      }
    } else if (game === 'leap') {
      if (process.env.SHEET) await capture('leap-start')
      await page.keyboard.press('Space')
      await state(1575)
      await capture('leap')
      if (process.env.SHEET) {
        await state(180)
        await capture('leap-near')
        await state(18600)
        await capture('leap-storm')
        await state(28 * 1000)
        await capture('leap-finish')
      }
    } else {
      if (process.env.SHEET) {
        await state(145)
        await capture('setu-intro')
      }
      await state(1650)
      if (process.env.SHEET) await capture('setu-start')
      for (const i of [6, 2, 8]) {
        const tile = (await state(300)).stones.find((t) => t.i === i)
        await page.mouse.click(width * tile.x, height * tile.y)
      }
      const data = await state(2740)
      assert.equal(data.phase, 'crossing')
      await capture('setu')
      if (process.env.SHEET) {
        await state(3937)
        await capture('setu-late')
      }
    }
  }
} finally {
  await browser.close()
}

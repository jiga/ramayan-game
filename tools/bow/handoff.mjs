// At release the held arrow becomes a projectile. The two models must render the same frame at age zero.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.BASE || 'http://127.0.0.1:5363/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const viewport = { width: 900, height: 1350 }
  const page = await browser.newPage({ viewport, offline: base.startsWith('file:') })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 200))
  })
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(base + '?test#bow', { timeout: 90000 })
  await page.waitForFunction(
    () => {
      if (!window.render_game_to_text || !window.advanceTime) return false
      const state = JSON.parse(render_game_to_text())
      return state.game === 'bow' && state.mode === 'play'
    },
    null,
    { timeout: 90000 },
  )
  await page.keyboard.press('m')
  await page.evaluate(() => advanceTime(1535))
  await page.mouse.move(410, 480)
  await page.mouse.down()

  // Read the game canvas alone. The controls and their prompts change on release.
  const capture = await page.evaluateHandle(() => {
    const game = document.querySelector('#world')
    const copy = document.createElement('canvas')
    copy.width = game.width
    copy.height = game.height
    const ctx = copy.getContext('2d', { willReadFrequently: true })
    let previous
    return () => {
      ctx.drawImage(game, 0, 0)
      const data = ctx.getImageData(0, 0, copy.width, copy.height).data
      const pixels = new Uint32Array(data.buffer)
      let changed = 0
      if (previous) {
        for (let i = 0; i < pixels.length; i++) if (pixels[i] !== previous[i]) changed++
      }
      previous = pixels
      const { shots, charge, held, wallTime, arrows, framing } = JSON.parse(render_game_to_text())
      return { shots, charge, held, wallTime, age: arrows[0]?.age, framing, changed, total: pixels.length }
    }
  })
  const before = await capture.evaluate((read) => read())
  assert.equal(before.total, viewport.width * viewport.height)
  assert.equal(before.framing, 'side')
  assert(before.held && before.charge === 1 && before.shots === 0)
  await page.mouse.up()
  const released = await capture.evaluate((read) => read())
  assert.equal(released.wallTime, before.wallTime)
  assert.equal(released.shots, 1)
  assert.equal(released.age, 0)
  assert.equal(released.changed, 0, released.changed + ' pixels changed at release.')

  // A blank or frozen canvas would also pass an equality check.
  await page.evaluate(() => advanceTime(1000 / 120))
  const next = await capture.evaluate((read) => read())
  assert(next.age > 0 && next.changed > 0, 'The first flight step must move the arrow.')
  assert.deepEqual(errors, [])
  console.log(released.total + ' pixels matched at release. The next step changed ' + next.changed + ' pixels.')
} finally {
  await browser.close()
}

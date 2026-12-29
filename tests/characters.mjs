// Check the same models from a phone layout and follow a shared link to a specific scene.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const base = process.env.BASE || 'http://127.0.0.1:5363/characters.html'
const out = process.env.SAVE || 'output/characters'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
try {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(60000)
  // Read the projection actually sent to the GPU. The scale must change without a page zoom.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const write = gl.uniformMatrix4fv
    gl.uniformMatrix4fv = function (location, transpose, matrix, ...rest) {
      if (matrix[11] === -1 && matrix[15] === 0) window.scaleY = matrix[5]
      return write.call(this, location, transpose, matrix, ...rest)
    }
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 255)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 255))
  })
  const capture = async (name, scene, file) => {
    await page.waitForFunction(
      ([name, scene]) =>
        document.querySelector('#name')?.textContent === name &&
        document.querySelector('#place')?.textContent === scene &&
        document.querySelector('#figure.ready'),
      [name, scene],
    )
    await page.waitForTimeout(430)
    assert.equal(await page.locator('[aria-current=true]').getAttribute('aria-label'), name)
    assert.match(await page.locator('#source').getAttribute('href'), /^https:\/\//)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    await page.screenshot({ path: out + '/' + file + '.jpg', quality: 94 })
    console.log(name, scene, file)
  }
  await page.goto(base + '#sita')
  await capture('Sita', 'Ashoka grove', 'grove')
  assert.equal(await page.locator('#people button').count(), 12)
  assert.equal(await page.locator('#moment option').count(), 6)
  await page.locator('#moment').selectOption({ label: 'The wedding' })
  await capture('Sita', 'The wedding', 'court')
  await page.locator('#next').tap()
  await capture('Hanuman', 'Return from Lanka', 'return')
  const box = await page.locator('#figure').boundingBox()
  const normal = await page.evaluate(() => window.scaleY)
  const client = await page.context().newCDPSession(page)
  const touch = (type, spread) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: spread
        ? [-1, 1].map((sign, id) => ({
            x: box.x + box.width / 2 + sign * spread,
            y: box.y + box.height / 4,
            id,
          }))
        : [],
    })
  await touch('touchStart', 40)
  for (const radius of [54, 72, 84, 96]) await touch('touchMove', radius)
  await touch('touchEnd', 0)
  await page.waitForFunction((v) => window.scaleY > 2 * v, normal)
  await capture('Hanuman', 'Return from Lanka', 'detail')
  await page.locator('#figure').focus()
  await page.keyboard.press('0')
  await page.waitForFunction((v) => Math.abs(window.scaleY - v) < 0.001, normal)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3)
  await page.mouse.wheel(0, -330)
  await page.waitForFunction((v) => window.scaleY > 1.5 * v, normal)
  await page.keyboard.press('0')
  await page.setViewportSize({ width: 844, height: 390 })
  await capture('Hanuman', 'Return from Lanka', 'wide')
  const wide = await page.locator('#figure').boundingBox()
  const wideScale = await page.evaluate(() => window.scaleY)
  await page.mouse.move(wide.x + wide.width * 0.89, wide.y + wide.height * 0.27)
  await page.mouse.wheel(0, -810)
  await page.waitForFunction((v) => window.scaleY > 3 * v, wideScale)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction((v) => Math.abs(window.scaleY - v) < 0.001, normal)
  await capture('Hanuman', 'Return from Lanka', 'restored')
  await page.locator('#spin').tap()
  assert.equal(await page.locator('#spin').getAttribute('aria-pressed'), 'true')
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.68, box.y + box.height * 0.55, { steps: 5 })
  await page.mouse.up()
  assert.equal(await page.locator('#spin').getAttribute('aria-pressed'), 'false')
  await page.goto(base + '#rama/draw')
  await capture('Rama', 'Full draw', 'grip')
  await page.locator('#zoom').tap()
  assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'), 'true')
  await capture('Rama', 'Full draw', 'full')
  await page.setViewportSize({ width: 844, height: 390 })
  await capture('Rama', 'Full draw', 'landscape')
  await page.goBack()
  await capture('Hanuman', 'Return from Lanka', 'back')
  await page.evaluate(() => {
    window.reset = document.getElementById('figure').getContext('webgl2').getExtension('WEBGL_lose_context')
    window.reset.loseContext()
  })
  await page.waitForSelector('#status button')
  await page.evaluate(() => window.reset.restoreContext())
  await capture('Hanuman', 'Return from Lanka', 'recovered')
  console.log('PASS scenes, pinch, wheel, reset, rotation, full figure, direct links, history and graphics recovery')
} finally {
  await browser.close()
}

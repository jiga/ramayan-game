// Rotate the camera with actual controls. All views must describe one physical instant.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const output = 'output/actor-next/checks/orbit'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const base = process.env.BASE || 'http://127.0.0.1:5363/'
const errors = []
try {
  for (const [width, height, touch] of [
    [1280, 800, false],
    [390, 844, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      offline: base.startsWith('file:'),
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 240))
    })
    await page.routeWebSocket(/.*/, () => {})
    const read = (ms = 0) =>
      page.evaluate((ms) => {
        if (ms) advanceTime(ms)
        return JSON.parse(render_game_to_text())
      }, ms)
    const photo = async (n) => page.screenshot({ path: output + '/' + width + '-' + n + '.jpg', quality: 92 })
    await page.goto(base + '?test#bow')
    await page.waitForFunction(
      () => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'bow',
      null,
      { timeout: 60000 },
    )
    const atRest = await read(1450)
    assert.equal(atRest.charge, 1)
    assert.equal(atRest.framing, 'side')
    if (!touch) {
      // The magnified view uses the live camera. It must not change the draw or the attack clock.
      await page.mouse.move(width * 0.36, height * 0.35)
      await page.mouse.wheel(0, -130)
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).zoom > 1.1)
      const zoomed = await read()
      assert.deepEqual(zoomed.bow, atRest.bow)
      assert.equal(zoomed.shots, 0)
      assert.equal(zoomed.time, atRest.time)
      await page.keyboard.press('z')
      assert.equal((await read()).zoom, 1)
      await page.keyboard.press('z')
      assert((await read()).zoom > 1.8)
      await page.keyboard.press('z')
    }
    const angle = page.locator('#angle')
    const r = await angle.boundingBox()
    const x = r.x + r.width * 0.5,
      y = r.y + r.height * 0.5
    const cdp = await page.context().newCDPSession(page)
    async function moveCamera(distance) {
      if (touch) {
        const touchEvent = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
        await touchEvent('touchStart', [{ x, y }])
        await touchEvent('touchMove', [{ x: x + distance, y }])
        await touchEvent('touchEnd', [])
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + distance, y)
        await page.mouse.up()
      }
    }
    const points = new Set()
    for (let i = 0; i < 16; i++) {
      await moveCamera(width / 16)
      const v = await read()
      assert.equal(v.framing, 'orbit')
      assert.equal(v.shots, 0)
      assert.equal(v.time, 0)
      assert.equal(v.attackPaused, true)
      for (const key of ['eye', 'nock', 'shelf', 'tip', 'grip', 'leftElbow', 'rightElbow'])
        assert.deepEqual(v.bow[key], atRest.bow[key], key)
      points.add(v.camera.join(','))
      if (i % 4 === 0) await photo(i)
    }
    assert.equal(points.size, 16)
    if (!touch) {
      const old = await read()
      await page.mouse.move(348, 420)
      await page.mouse.down({ button: 'right' })
      await page.mouse.move(667, 393)
      await page.mouse.up({ button: 'right' })
      await page.mouse.wheel(0, -150)
      const next = await read(120)
      assert.notDeepEqual(old.camera, next.camera)
      assert.equal(next.shots, 0)
    }
    if (touch) await angle.tap()
    else await angle.click()
    assert.equal((await read(120)).framing, 'shoulder')
    await page.keyboard.press('c')
    assert.equal((await read(110)).framing, 'side')
    await page.keyboard.press('Space')
    const shot = await read(2300)
    assert.equal(shot.shots, 1)
    assert.equal(shot.stopped, 2)
    console.log(width, points.size, 'angles and a successful shot.', shot.lives, 'shields')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

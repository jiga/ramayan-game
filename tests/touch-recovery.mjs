// Run against a local HTTP build so Chrome can enforce the gamepad policy.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://127.0.0.1:5363/'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const client = await page.context().newCDPSession(page)
const errors = []
page.setDefaultTimeout(60000)
page.on('pageerror', (e) => errors.push(e.message))
const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
const state = (ms = 0) =>
  page.evaluate((ms) => {
    if (ms) advanceTime(ms)
    return JSON.parse(render_game_to_text())
  }, ms)
const wait = (id) =>
  page.waitForFunction((id) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === id, id)
async function center(selector) {
  const r = await page.locator(selector).boundingBox()
  return { id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 }
}

try {
  await page.routeWebSocket(/.*/, () => {})
  await page.route(base + '?test', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'Permissions-Policy': 'gamepad=()' } })
  })
  await page.goto(base + '?test#epic/shiva')
  await wait('shiva')

  // The first contact rests on a toolbar button. The other finger must still control the game.
  const audio = await center('#audio')
  const second = { id: 2, x: 250, y: 385 }
  await touch('touchStart', audio)
  await touch('touchStart', audio, second)
  assert.equal((await state(240)).pressed, true)
  await touch('touchCancel')
  assert.equal((await state(40)).pressed, false)

  // A lost capture can leave a finger on the glass. A fresh press must take over.
  const first = { id: 1, x: 125, y: 347 }
  const world = page.locator('#world')
  await world.evaluate((el) => el.addEventListener('pointerdown', (e) => (window.owner = e.pointerId), { once: true }))
  await touch('touchStart', first)
  await touch('touchMove', { ...first, x: 180 })
  assert.equal((await state(120)).pressed, true)
  await world.evaluate((el) => el.releasePointerCapture(window.owner))
  const resting = { ...first, x: 212 }
  await touch('touchMove', resting)
  await page.waitForFunction(() => !JSON.parse(render_game_to_text()).pressed, null, { timeout: 3000 })
  await touch('touchStart', resting, second)
  assert.equal((await state(610)).pressed, true)
  await touch('touchEnd')
  const shot = await state(340)
  assert.equal(shot.attempt, 1)
  assert.equal(shot.round, 1)

  // Exercise the real browser restriction while the RPG accepts touch input.
  await page.goto(base + '?test#rpg')
  await wait('rpg')
  assert.equal(await page.evaluate(() => document.featurePolicy.allowsFeature('gamepad')), false)
  await state(1500)
  const bow = await center('[data-button=bow]')
  await touch('touchStart', bow)
  assert.equal((await state(410)).player.action, 'draw')
  await touch('touchCancel')
  assert.equal((await state(100)).mode, 'pause')
  const fixed = await state()
  assert.equal(fixed.picture.quality, 'Native')
  for (const mode of ['Auto', 'Performance', 'Native']) {
    await page.tap('[data-link=resolution]')
    const result = await state()
    assert.equal(result.picture.quality, mode)
    assert.equal(result.picture.native, mode !== 'Performance')
    assert.equal(result.time, fixed.time)
    assert.deepEqual(result.player.position, fixed.player.position)
  }
  await page.tap('[data-link=resume]')
  const resumed = await state(470)
  assert.equal(resumed.mode, 'play')
  assert.equal(resumed.arrows.length, 0)
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await page.setViewportSize({ width: 844, height: 390 })
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await page.waitForFunction(() => document.querySelector('#world').width === 844)
  const background = await state()
  assert.equal(background.mode, 'pause')
  assert.equal(background.time, resumed.time)
  await page.tap('[data-link=resume]')
  assert((await state(220)).time > resumed.time)
  assert.deepEqual(errors, [])
  console.log('PASS toolbar overlap, lost capture, one release and touch recovery with gamepad access denied')
} finally {
  await browser.close()
}

// Use real pointer, keyboard and touch events. The test clock advances the same game loop as the browser.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const folder = 'output/third/bow'
mkdirSync(folder, { recursive: true })
const origin = process.env.BASE || 'http://127.0.0.1:5363/'
const errors = []
async function play(width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: touch,
    isMobile: touch,
    offline: origin.startsWith('file:'),
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.routeWebSocket(/.*/, () => {})
  const ready = () =>
    page.waitForFunction(
      () => window.render_game_to_text && JSON.parse(window.render_game_to_text()).game === 'bow',
      null,
      { timeout: 60000 },
    )
  const read = (ms = 0) =>
    page.evaluate((ms) => {
      if (ms) window.advanceTime(ms)
      return JSON.parse(window.render_game_to_text())
    }, ms)
  const snap = (label) => page.screenshot({ path: folder + '/' + width + '-' + label + '.jpg', quality: 91 })
  const move = (t) => page.mouse.move(t.x * width, t.y * height)
  const tap = (t) =>
    touch ? page.touchscreen.tap(t.x * width, t.y * height) : page.mouse.click(t.x * width, t.y * height)
  const restart = async () => {
    await page.keyboard.press('r')
    await ready()
    return read(200)
  }
  const shoulder = async () => {
    const initial = await restart()
    assert.equal(initial.framing, 'side')
    if (touch) await page.tap('#angle')
    else await page.click('#angle')
    const manual = await read(150)
    assert.equal(manual.framing, 'shoulder')
    assert.equal(manual.shots, 0)
    return manual
  }
  const recorded = new Set()
  await page.goto(origin + '?test#bow')
  await ready()
  let s = await read(850)
  assert.equal(s.started, false)
  assert.equal(s.shots, 0)
  await snap('ready')
  if (touch) {
    const cdp = await page.context().newCDPSession(page)
    const target = s.targets[0]
    const dispatch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await dispatch('touchStart', [{ x: target.x * width, y: target.y * height }])
    s = await read(820)
    assert.equal(s.charge, 1)
    assert.equal(s.framing, 'side')
    await snap('charge-touch')
    await dispatch('touchEnd', [])
    s = await read(330)
    assert.equal(s.view, 'flight')
    assert.equal(s.stopped, 0)
    await snap('follow-touch')
    // The second hit must follow the expanding shock front, after the first impact.
    while (s.stopped === 0 && s.time < 1.2) s = await read(50)
    assert.equal(s.stopped, 1)
    assert.equal(s.lastImpact.kind, 'strike')
    assert.equal(s.pulses.length, 1)
    const start = s.lastImpact.time
    while (s.stopped === 1 && s.time < start + 0.5) s = await read(40)
    assert.equal(s.stopped, 2)
    assert.equal(s.lastImpact.kind, 'chain')
    assert(s.lastImpact.time > start && s.lastImpact.time < start + 0.36)
    assert.equal(s.shots, 1)
    assert.equal(s.lives, 3)
    console.log('Touch hold and release', s.stopped, 'hits')
    s = await shoulder()
  } else {
    // A held shot must not fire when pause cancels the draw.
    await move(s.targets[0])
    await page.mouse.down()
    await read(812)
    await page.keyboard.press('p')
    await page.mouse.up()
    s = await read(1500)
    assert.equal(s.shell, 'pause')
    assert.equal(s.shots, 0)
    await page.keyboard.press('p')
    await restart()
    await page.keyboard.press('c')
    assert.equal((await read()).framing, 'shoulder')
    // Start off target and steer to the current fireball, independent of its launch angle.
    await page.keyboard.down('ArrowRight')
    await page.keyboard.down('ArrowUp')
    s = await read(202)
    await page.keyboard.up('ArrowUp')
    await page.keyboard.up('ArrowRight')
    assert.equal(s.lock, null)
    for (const [axis, key, span] of [
      ['x', 'ArrowLeft', width],
      ['y', 'ArrowDown', height],
    ]) {
      const target = s.targets[0]
      const duration = (Math.abs(s.aim[axis] - target[axis]) * span * 1000) / (0.88 * Math.min(width, height))
      await page.keyboard.down(key)
      s = await read(duration)
      await page.keyboard.up(key)
    }
    assert.equal(s.lock, 1)
    await page.keyboard.down('Space')
    s = await read(825)
    console.log('Keyboard lock', s.lock, 'aim', s.aim)
    await page.keyboard.up('Space')
    s = await read(2100)
    console.log('Keyboard result', s.stopped, s.shots)
    assert.equal(s.stopped, 2)
    assert.equal(s.shots, 1)
    await shoulder()
    await tap({ x: 0.6, y: 0.71 })
    s = await read(800)
    console.log('Water', s.lastImpact)
    assert.equal(s.lastImpact.kind, 'water')
    await snap('water')
    await shoulder()
    await tap({ x: 0.82, y: 0.134 })
    s = await read(1410)
    assert.equal(s.stopped, 0)
    assert.equal(s.arrows.length, 1)
    assert(s.arrows[0].position[1] > 8)
    await shoulder()
  }
  await tap({ x: 0.5, y: 0.87 })
  s = await read(370)
  assert.equal(s.lastImpact?.kind, 'stone')
  s = await read(1850)
  await snap('threat')
  s = await read(280)
  await snap('hit')
  s = await read(18000)
  console.log(width, 'loss', s.lives, s.stopped, s.time)
  assert.equal(s.shell, 'lost')
  assert.equal(s.lives, 0)
  await snap('lost')
  await page.click('#primary')
  await ready()
  s = await read(300)
  let count = 0
  while (s.shell === 'play' && count++ < 185) {
    if (!s.targets.length || s.arrows.length || !s.ready || s.view !== 'bow') {
      s = await read(210)
      continue
    }
    const t = s.targets[0]
    const initialDraw = s.charge
    const wantCharge = !touch && t.secondsLeft > 1.62
    if (wantCharge) {
      await move(t)
      await page.mouse.down()
      s = await read(820)
      if (!recorded.has('draw')) {
        assert.equal(s.charge, 1)
        await snap('draw')
        recorded.add('draw')
      }
      await page.mouse.up()
    } else await tap(t)
    const previous = s.stopped
    const beforeShot = s.shots
    s = await read(110)
    for (let tick = 0; s.releasing && tick < 10; tick++) s = await read(30)
    assert.equal(s.shots, beforeShot + 1)
    if (s.shots === 1) {
      assert.equal(s.stopped, 0)
      assert.equal(s.arrows.length, 1)
      assert(s.arrows[0].velocity[2] < -20)
      assert.equal(s.lastLaunch.charge, touch ? initialDraw : 1)
      s = await read(220)
      assert.equal(s.stopped, 0)
      await snap('flight')
    }
    let ticks = 0
    while ((s.arrows.length || s.view !== 'bow') && ticks++ < 40 && s.shell === 'play') {
      s = await read(112)
      if (s.view === 'impact' && !recorded.has('impact')) {
        await snap('impact')
        recorded.add('impact')
      }
    }
    console.log(
      width,
      'shoot',
      t.id,
      t.secondsLeft.toFixed(2),
      s.shots,
      previous,
      '->',
      s.stopped,
      'lives',
      s.lives,
      'last',
      s.lastImpact?.kind,
      'time',
      s.time.toFixed(2),
    )
  }
  await snap('end')
  console.log('Result', width, s.shell, s.stopped, s.shots, s.lives, s.time, 'wall', s.wallTime)
  assert.equal(s.shell, 'won')
  assert.equal(s.lives, 3)
  assert.equal(s.stopped, 18)
  assert(touch ? s.shots === 18 : s.shots < 18)
  await page.close()
}
try {
  await play(1280, 800, false)
  await play(390, 844, true)
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  if (errors.length) console.log('Browser errors', errors)
  await browser.close()
}

// Exercise the two camera angles with real input events. The side camera must
// not start an attack that the player cannot see.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const base = process.env.BASE || 'http://127.0.0.1:5363/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const out = 'output/third/motion/form'
mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, offline: base.startsWith('file:') })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  await page.routeWebSocket(/.*/, () => {})
  const ready = () =>
    page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'bow', null, {
      timeout: 60000,
    })
  const read = (ms) =>
    page.evaluate((ms) => {
      if (ms) advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  const snap = (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
  const move = (t) => page.mouse.move(t.x * 1440, t.y * 900)
  const restart = async () => {
    await page.keyboard.press('r')
    await ready()
    return read(175)
  }
  await page.goto(base + '?test#bow')
  await ready()
  let s = await read(4900)
  assert.equal(s.framing, 'side')
  await page.mouse.move(700, 470)
  await page.mouse.down()
  s = await read(6500)
  assert.equal(s.framing, 'side')
  assert.equal(s.charge, 1)
  assert.equal(s.time, 0)
  assert.equal(s.lives, 3)
  assert.equal(s.attackPaused, true)
  await snap('study')
  const pose = s.bow
  await page.keyboard.press('c')
  s = await read(0)
  assert.equal(s.framing, 'shoulder')
  for (const key of ['nock', 'tip', 'shelf', 'direction', 'grip', 'hook'])
    assert.deepEqual(s.bow[key], pose[key], key + ' changed when camera switched')
  await page.keyboard.press('c')
  await page.mouse.up()
  s = await read(0)
  assert.equal(s.shots, 1)
  assert.equal(s.attackPaused, false)
  assert.equal(s.arrows[0].age, 0)
  assert.deepEqual(
    s.lastLaunch.tip,
    pose.tip.map((x) => +x.toFixed(4)),
  )
  await snap('loose')
  s = await read(75)
  assert.equal(s.framing, 'side')
  assert(s.arrows[0].velocity[2] < -70)
  assert(s.bow.hook[2] > pose.hook[2] + 0.001)
  await snap('depart')
  s = await read(175)
  assert.equal(s.framing, 'side')
  assert(s.bow.hook[2] > pose.hook[2] + 0.07)
  await snap('follow')
  s = await read(122)
  assert.equal(s.view, 'flight')
  assert.equal(s.framing, 'flight')
  await snap('flight')
  s = await read(2130)
  assert.equal(s.stopped, 2)
  assert.equal(s.lives, 3)
  console.log('6.5-second hold, camera continuity, launch and follow-through passed.')
  for (const lane of [0, 1])
    for (const delay of [0, 280, 850, 1108]) {
      s = await restart()
      if (delay >= 850) {
        await page.keyboard.press('c')
        s = await read(70)
        await move(s.targets[lane])
        await page.mouse.down()
        s = await read(delay)
      } else {
        await page.mouse.move(700, 470)
        await page.mouse.down()
        s = await read(850)
        await move(s.targets[lane])
        s = await read(delay)
        await move(s.targets[lane])
        s = await read(0)
      }
      assert.equal(s.framing, 'shoulder')
      assert.equal(s.lock, lane + 1)
      assert.equal(s.charge, 1)
      await page.mouse.up()
      const fired = await read(0)
      s = await read(2050)
      console.log('Target', lane + 1, 'shot at', fired.time.toFixed(3), 'hits', s.stopped, 'shields', s.lives)
      assert.equal(s.shots, 1)
      assert.equal(s.stopped, 2)
      assert.equal(s.lives, 3)
    }
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
}

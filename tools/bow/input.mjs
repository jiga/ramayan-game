// Run all checks on a real browser, including the time between shots.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.BASE || 'http://127.0.0.1:5363/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const failures = []
function check(label, condition, details) {
  if (!condition) failures.push(label)
  console.log(condition ? 'PASS' : 'FAIL', label, details)
}
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, offline: base.startsWith('file:') })
  page.on('pageerror', (error) => failures.push(error.message))
  await page.routeWebSocket(/.*/, () => {})
  const read = (ms) =>
    page.evaluate((ms) => {
      if (ms) advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  const ready = async () => {
    await page.waitForFunction(
      () => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'bow',
      null,
      { timeout: 60000 },
    )
    return read(212)
  }
  const restart = async () => {
    await page.keyboard.press('r')
    return ready()
  }
  await page.goto(base + '?test#bow')
  await ready()
  await page.keyboard.press('c')
  await page.mouse.move(229.44, 247.04)
  const manual = await read(400)
  check(
    'Aim follows hover after a camera change',
    Math.abs(manual.aim.x - 0.239) < 0.001 && Math.abs(manual.aim.y - 0.386) < 0.001,
    manual.aim,
  )
  await page.keyboard.press('c')
  await page.keyboard.down('Space')
  const initial = await read(315)
  await page.mouse.click(660, 440)
  let s = await read(0)
  check('Mouse cannot release a keyboard draw', s.shots === 0 && s.held && s.aim.x === initial.aim.x, s.shots)
  await page.keyboard.up('Space')
  s = await read(220)
  check('One release gives one shot', s.shots === 1, s.shots)
  await page.mouse.down()
  s = await read(1300)
  check('A hold through recovery draws the next arrow', s.held && s.charge >= 0.99, s.charge)
  await page.keyboard.press('Space')
  s = await read(0)
  check('Space cannot release a mouse draw', s.held && s.shots === 1, s.shots)
  await page.mouse.up()
  s = await read(0)
  check('Mouse release fires the second shot', s.shots === 2, s.shots)

  await restart()
  await page.keyboard.down('Space')
  const beforeTurn = await read(825)
  assert.equal(beforeTurn.lock, 1)
  for (const [width, height] of [
    [390, 844],
    [960, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.dispatchEvent(new Event('resize')))
    const turn = await read(0)
    check('Retain target on resize', turn.lock === beforeTurn.lock && turn.charge === 1, [width, height, turn.lock])
  }
  await page.keyboard.press('p')
  await page.keyboard.up('Space')
  await page.keyboard.press('p')
  s = await read(3250)
  check('An opening pause does not start the attack', s.shots === 0 && s.time === 0 && s.lives === 3, [s.time, s.lives])
  await page.keyboard.press('Space')
  await read(100)
  await page.keyboard.press('Space')
  s = await read(890)
  check('A tap released during recovery does not fire later', s.shots === 1 && !s.held, s.shots)
  await page.keyboard.press('Space')
  await read(50)
  await page.keyboard.down('Space')
  await page.keyboard.press('p')
  await page.keyboard.up('Space')
  await page.keyboard.press('p')
  s = await read(800)
  check('Pause clears a pending draw', !s.held && s.shots === 2, s.shots)

  await restart()
  await page.keyboard.press('c')
  await page.mouse.click(680, 123)
  s = await read(3500)
  assert.equal(s.lives, 1)
  s = await read(((Math.floor(s.targets[0].secondsLeft * 120) - 1) * 1000) / 120)
  assert.equal(s.lives, 1)
  await page.mouse.click(680, 123)
  const hit = await read(25)
  assert.equal(hit.lives, 0)
  s = await read(745)
  const last = s.arrows.find((a) => a.id === 2)
  check('The last shaft continues after a lethal hit', !last || last.age > 0.72, last?.age)
  check('No shot hint after a result', s.hud.hint === '' && !s.ready, [s.hud.hint, s.ready])
  s = await read(320)
  check('No score change after a result', s.shell === 'lost' && s.stopped === hit.stopped, s.shell)
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}

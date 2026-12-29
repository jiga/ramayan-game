// Test the standard gamepad mapping in play. Supply input to the browser without a physical controller.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 1040, height: 664 }, offline: base.startsWith('file:') })
const issues = []
try {
  await page.routeWebSocket(/.*/, () => {})
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 224))
  })
  await page.addInitScript(() => {
    window.controller = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      mapping: 'standard',
      connected: true,
    }
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [window.controller.connected ? window.controller : null],
    })
  })
  await page.goto(base + '?test#rpg')
  await page.waitForFunction(
    () => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'rpg',
    null,
    { timeout: 59000 },
  )
  await page.click('#audio')
  const act = (ms, axes = [], press = [], connected = true) =>
    page.evaluate(
      ([ms, axes, press, connected]) => {
        controller.connected = connected
        controller.axes = Array.from({ length: 4 }, (_, i) => axes[i] || 0)
        controller.buttons.forEach((b, i) => (b.pressed = press.includes(i)))
        advanceTime(ms)
        return JSON.parse(render_game_to_text())
      },
      [ms, axes, press, connected],
    )
  const atRest = await act(1580)
  let s = await act(422, [0.12, 0.13, 0.12, -0.12])
  assert.deepEqual(s.player.position, atRest.player.position)
  assert.equal(s.camera.yaw, atRest.camera.yaw)
  s = await act(955, [0, -0.99], [10])
  assert(s.player.position[2] < -5)
  console.log('dead zone and sprint', s.player.position)
  s = await act(286, [0, 0, -0.6, 0.2])
  assert(s.camera.yaw > 0.1)
  console.log('camera', s.camera.yaw, s.camera.pitch)
  s = await act(285, [], [0])
  assert.equal(s.player.action, 'jump')
  assert(!s.player.grounded)
  await act(600)
  s = await act(153, [], [1])
  assert.equal(s.player.action, 'roll')
  await act(750)
  s = await act(260, [], [5])
  assert.equal(s.player.action, 'cut')
  await act(576)
  s = await act(210, [], [4])
  assert.equal(s.player.action, 'guard')
  await act(713)
  s = await act(867, [], [6])
  assert.equal(s.player.action, 'draw')
  assert.equal(s.player.draw, 1)
  // This turn aims into the left pillar. Check flight first and then contact.
  s = await act(26)
  assert(s.arrows.some((a) => a.source === 'rama'))
  const release = s.arrows[0]
  assert(release.velocity[0] < 0 && release.velocity[2] < 0)
  await act(8)
  s = await act(38)
  assert.equal(s.player.action, 'release')
  assert.equal(s.arrows.length, 0)
  console.log('jump, roll, cut, guard, draw and release into the gate', release.position)
  await act(1055)
  s = await act(267, [], [6])
  assert.equal(s.player.action, 'draw')
  s = await act(51, [], [], false)
  assert.equal(s.mode, 'pause')
  assert.equal(s.player.action, 'move')
  await act(133)
  s = await act(70, [], [9])
  assert.equal(s.mode, 'play')
  s = await act(682)
  assert.equal(s.arrows.length, 0)
  assert.deepEqual(issues, [])
  console.log('PASS disconnect during draw, pause and resume without firing')
} finally {
  await browser.close()
}

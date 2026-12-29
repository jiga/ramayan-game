// Reproduce the short camera arm beside the sage. Then inspect a paused draw with the photo camera.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/rpg/camera'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'] })
const p = await b.newPage({
  viewport: { width: 1240, height: 736 },
  acceptDownloads: true,
  offline: base.startsWith('file:'),
})
const errors = [],
  samples = []
try {
  await p.routeWebSocket(/.*/, () => {})
  p.setDefaultTimeout(50000)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 190)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 460))
  })
  let s
  async function tick(ms = 0) {
    s = await p.evaluate((ms) => {
      advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
    assert.deepEqual(errors, [])
    return s
  }
  const key = (k) => p.keyboard.press(k)
  async function hold(k, ms, after = 0) {
    await p.keyboard.down(k)
    await tick(ms)
    await p.keyboard.up(k)
    if (after) await tick(after)
  }
  const shot = (name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 94 })
  await p.goto(base + '?test#rpg')
  await p.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'rpg')
  await key('m')
  await tick(1433)
  await hold('ArrowRight', 133, 33)
  await hold('w', 1367, 145)
  assert.equal(s.available?.id, 'ally')
  await key('e')
  await tick(751)
  assert.equal(s.mode, 'guide')
  await shot('guide')
  await p.click('[data-link=resume]')
  await tick(45)
  const theta = Math.atan2(s.player.position[0] + 3.65, s.player.position[2] + 15)
  await hold('ArrowLeft', ((theta - s.camera.yaw) / 2.81) * 1000, 162)
  await hold('ArrowUp', 64, 162)
  await p.keyboard.down('Shift')
  await p.keyboard.down('w')
  for (let i = 0; i < 33; i++) {
    await tick(1000 / 30)
    if (i === 0 || i === 5 || i === 17 || i === 31) await shot('turn' + i)
    const [x, y, z] = s.player.position,
      [cx, cy, cz] = s.camera.eye
    const dxz = Math.hypot(x - cx, z - cz)
    const upper = Math.hypot(x - cx, cy - Math.min(y + 1.9, Math.max(y, cy)), z - cz)
    samples.push({ position: [x, y, z], eye: [cx, cy, cz], dxz, upper })
    assert(upper > 0.559, 'lens too close to character ' + upper)
    assert(s.camera.subject.visible && s.camera.subject.y < 0.89 && s.camera.subject.y > 0.05, 'lost sight of Rama')
  }
  await p.keyboard.up('w')
  await p.keyboard.up('Shift')
  await tick(637)
  await p.keyboard.down('b')
  await tick(932)
  assert.equal(s.player.action, 'draw')
  await shot('game')
  const pose = s.player,
    time = s.time,
    previous = s.camera
  await key('z')
  await tick(1276)
  assert.equal(s.mode, 'photo')
  assert.deepEqual(s.player, pose)
  await p.mouse.move(817, 333)
  await p.mouse.down()
  await p.mouse.move(301, 392, { steps: 12 })
  await p.mouse.up()
  await p.mouse.wheel(0, 400)
  await tick(1840)
  assert.notDeepEqual(s.camera.eye, previous.eye)
  assert.equal(s.time, time)
  assert.deepEqual(s.player, pose)
  await shot('photo')
  await p.getByRole('slider', { name: 'Focal length' }).fill('52')
  await p.getByRole('slider', { name: 'Background blur' }).fill('32')
  await tick()
  const pending = p.waitForEvent('download', { timeout: 8000 })
  await p.click('[data-photo=save]')
  await tick(67)
  await (await pending).saveAs(out + '/still.png')
  const photo = readFileSync(out + '/still.png')
  assert.equal(photo.readUInt32BE(16), 1240)
  assert.equal(photo.readUInt32BE(20), 736)
  assert(photo.length > 30000)
  await p.click('[data-photo=reset]')
  await tick(100)
  assert.deepEqual(s.camera.eye, previous.eye)
  await p.keyboard.up('b')
  await p.click('[data-photo=exit]')
  await tick(193)
  assert.equal(s.mode, 'play')
  assert.equal(s.arrows.length, 0)
  console.log(
    'PASS Near shoulder',
    Math.min(...samples.map((o) => o.upper)),
    'm. Frozen pose, orbit, zoom, PNG and return.',
  )
} finally {
  writeFileSync(out + '/stats.json', JSON.stringify({ samples, errors }, null, 2))
  await b.close()
}

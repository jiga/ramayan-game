// Measure the live browser clock, with no fixed frame capture or test-time acceleration.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const width = Number(process.env.W || 1280),
  height = Number(process.env.H || 720)
const deviceScaleFactor = Number(process.env.DPR || 1)
const out = process.env.SAVE || 'output/rpg/performance'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'] })
try {
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor, offline: base.startsWith('file:') })
  await p.routeWebSocket(/.*/, () => {})
  const issues = [],
    report = { width, height, deviceScaleFactor, base }
  p.on('pageerror', (e) => issues.push(e.message.slice(0, 160)))
  p.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 207))
  })
  p.setDefaultTimeout(64000)
  const start = Date.now()
  await p.goto(base + '#rpg')
  await p.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'rpg')
  report.startMs = Date.now() - start
  console.log('load ms', report.startMs)
  await p.keyboard.press('m')
  const read = () => p.evaluate(() => JSON.parse(render_game_to_text()))
  if (process.env.QUALITY === 'performance') await p.keyboard.press('n')
  report.picture = (await read()).picture
  assert.equal(report.picture.native, process.env.QUALITY !== 'performance')
  if (report.picture.native) {
    assert.equal(report.picture.width, width * deviceScaleFactor)
    assert.equal(report.picture.height, height * deviceScaleFactor)
  }
  const count = (name, n = 120) =>
    p
      .evaluate(async (n) => {
        const data = []
        let ready = 0
        const frames = []
        const first = JSON.parse(render_game_to_text())
        await new Promise((resolve) => {
          function tick(t) {
            if (ready) frames.push(t - ready)
            ready = t
            if (frames.length >= n) resolve()
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        })
        const last = JSON.parse(render_game_to_text())
        const period = frames.reduce((a, b) => a + b, 0)
        data.push(...frames.sort((a, b) => a - b))
        return {
          frames: frames.length,
          fps: +((frames.length * 1e3) / period).toFixed(2),
          p50: +data[Math.floor(n * 0.5)].toFixed(1),
          p95: +data[Math.floor(n * 0.95)].toFixed(1),
          worst: +data.at(-1).toFixed(1),
          start: first.player.position,
          end: last.player.position,
          hp: last.player.hp,
          active: last.foes.filter((f) => f.active).length,
        }
      }, n)
      .then((summary) => {
        report[name] = summary
        console.log(name, summary)
      })
  await count('warmup', 40)
  await count('start')
  await p.keyboard.down('w')
  await count('travel')
  await p.keyboard.up('w')
  let state = await read()
  if (state.player.position[2] > -22) {
    await p.keyboard.down('Shift')
    await p.keyboard.down('w')
    await p.waitForFunction(() => JSON.parse(render_game_to_text()).player.position[2] < -22)
    await p.keyboard.up('w')
    await p.keyboard.up('Shift')
  }
  await p.keyboard.press('q')
  await p.keyboard.down('b')
  await count('archery', 81)
  await p.keyboard.up('b')
  await count('duel', 128)
  await p.keyboard.press('k')
  await count('attack', 75)
  await p.screenshot({ path: out + '/after.jpg', quality: 91 })
  report.final = (await read()).player
  writeFileSync(out + '/fps.json', JSON.stringify({ report, issues }, null, 2))
  assert.deepEqual(issues, [])
  assert(report.travel.end[2] < -2.5)
  assert.equal(report.archery.active > 0, true)
} finally {
  await b.close()
}

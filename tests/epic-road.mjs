import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const root = process.env.BASE || pathToFileURL('dist/index.html').href
const ids = process.argv.length > 2 ? process.argv.slice(2) : ['ganga', 'guha', 'dasharatha', 'valmiki', 'sarayu']
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
const out = 'output/epic/checks/river'
mkdirSync(out, { recursive: true })
const failures = []
try {
  for (const touch of process.env.TOUCH === '1' ? [true] : process.env.TOUCH === '0' ? [false] : [false, true]) {
    const width = touch ? 390 : 1100,
      height = touch ? 844 : 690
    const p = await b.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      offline: root.startsWith('file:'),
    })
    p.setDefaultTimeout(75000)
    await p.routeWebSocket(/.*/, () => {})
    p.on('console', (m) => {
      if (m.type() === 'error') failures.push(m.text().slice(0, 470))
    })
    p.on('pageerror', (e) => failures.push(e.message.slice(0, 420)))
    const state = (ms = 0) =>
      p.evaluate((ms) => {
        if (ms) advanceTime(ms)
        return JSON.parse(render_game_to_text())
      }, ms)
    const ready = (id) =>
      p.waitForFunction((id) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === id, id)
    const snap = (id) => p.screenshot({ path: out + '/' + id + '-' + width + '.jpg', quality: 93, scale: 'css' })
    const press = async (pt) =>
      touch ? await p.touchscreen.tap(pt.x * width, pt.y * height) : p.keyboard.press('Space')
    for (const [i, id] of ids.entries()) {
      try {
        await p.goto(root + '?test#epic/' + id)
        await ready(id)
        if (!i) await p.keyboard.press('m')
        let s = await state(1878)
        await snap(id + '-open')
        s = await state(6713)
        assert(!s.started)
        if (id === 'dasharatha') {
          for (let k = 0; k < 178 && s.stage < 4; k++) {
            if (!s.floating && s.aligned) {
              await press({ x: 0.5, y: 0.71 })
              s = await state(1564)
            } else s = await state(93)
            if (k === 15) await snap(id + '-mid')
          }
          assert.equal(s.stage, 4)
          assert(s.hud.detail.startsWith('4 / 4'))
          assert.equal(s.hud.progress, 1)
          await snap('last-lamp')
        } else {
          let safe = 0
          for (let j = 0; j < 22 && s.next && s.shell === 'play'; j++) {
            const goal = s.next
            if (touch) {
              assert(goal.x > 0 && goal.x < 1 && goal.y > 0 && goal.y < 1, JSON.stringify(goal))
              await press(goal)
              s = await state(38)
              assert(Math.abs(s.aim - goal.lane) < 0.1, [id, j, s.aim, goal.lane])
            } else {
              const delta = goal.lane - s.aim
              const key = delta < 0 ? 'ArrowLeft' : 'ArrowRight'
              await p.keyboard.down(key)
              s = await state(Math.max(12, (Math.abs(delta) / 5.81) * 1000))
              await p.keyboard.up(key)
            }
            if (j === 2) {
              await p.keyboard.press('p')
              const u = await state(25871)
              assert.equal(u.shell, 'pause')
              assert.equal(s.distance, u.distance)
              await p.click('#primary')
            }
            s = await state(Math.max(28, ((goal.d - s.distance + 0.38) / s.speed) * 1000))
            if (j === 3) await snap(id + '-mid')
            if (s.index !== safe) {
              assert.equal(s.hits, s.index, 'Miss after ' + goal.d + ' m. ' + JSON.stringify(s))
              safe = s.index
            }
          }
          assert.equal(s.miss, 0)
        }
        s = await state(6785)
        assert.equal(s.shell, 'won')
        await snap(id + '-won')
        if (!touch && id !== 'dasharatha') {
          await p.click('#retry')
          await ready(id)
          await p.keyboard.press('Space')
          const loss = await state(29500)
          assert.equal(loss.shell, 'lost')
          await p.keyboard.press('r')
          await ready(id)
          assert.equal((await state(456)).index, 0)
        }
        console.log('PASS', id, width, s.stage ?? s.hits)
      } catch (e) {
        console.log('FAIL', id, width, String(e).slice(0, 690))
        failures.push(id + ' ' + width)
        await snap(id + '-failed')
      }
    }
    await p.close()
  }
  assert.deepEqual(failures, [])
} finally {
  await b.close()
}

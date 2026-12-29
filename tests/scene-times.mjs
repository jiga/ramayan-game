// Measure active play and retained GL resources across real route changes in one phone-size page.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {
  BASE = 'http://127.0.0.1:5363/',
  SAVE = 'output/pace/scenes',
  ROUTES = 'title,rpg,bow,leap,setu,epic/birth,epic/ganga,epic/tataka,epic/bharata,epic/mountain',
  REPEAT = '2',
  DPR = '3',
  CPU,
  OLD,
} = process.env
mkdirSync(SAVE, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'] })
const page = await b.newPage({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: +DPR,
  isMobile: true,
  hasTouch: true,
  offline: BASE.startsWith('file:'),
})
const issues = [],
  runs = []
page.setDefaultTimeout(75000)
page.on('pageerror', (e) => issues.push(e.message.slice(0, 230)))
page.on('console', (m) => {
  if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION|GL_OUT_OF_MEMORY/.test(m.text()))
    issues.push(m.text().slice(0, 190))
})
await page.routeWebSocket(/.*/, () => {})
const cdp = await page.context().newCDPSession(page)
if (CPU) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +CPU })
await page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype
  const live = (window.live = { Texture: 0, Buffer: 0, Framebuffer: 0, Renderbuffer: 0, Program: 0, VertexArray: 0 })
  for (const key of Object.keys(live)) {
    const create = gl['create' + key],
      drop = gl['delete' + key]
    const refs = new WeakSet()
    gl['create' + key] = function (...args) {
      const item = create.apply(this, args)
      if (item) {
        live[key]++
        refs.add(item)
      }
      return item
    }
    gl['delete' + key] = function (item) {
      if (refs.delete(item)) live[key]--
      return drop.call(this, item)
    }
  }
  window.ticks = []
  window.stalls = []
  let fresh = false
  const draw = gl.drawArrays
  gl.drawArrays = function (...args) {
    fresh = true
    return draw.apply(this, args)
  }
  const tick = (t) => {
    if (fresh) window.ticks.push(performance.now())
    fresh = false
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  new PerformanceObserver((list) => {
    for (const t of list.getEntries()) window.stalls.push([t.startTime, t.duration])
  }).observe({ type: 'longtask', buffered: true })
})
const clock = () => page.evaluate(() => performance.now())
const state = () => page.evaluate(() => JSON.parse(render_game_to_text()))
const sleep = (ms) => page.waitForTimeout(ms)
const go = async (route) => {
  await page.evaluate((route) => (location.hash = route), route)
  await page.waitForFunction((id) => {
    const s = JSON.parse(render_game_to_text())
    return id === 'adventures'
      ? s.mode === 'menu'
      : id === 'title'
        ? s.mode === 'title'
        : s.game === id && s.shell === 'play'
  }, route.split('/').at(-1))
}
const resources = () => page.evaluate(() => ({ ...window.live }))
const stats = async (start) =>
  page.evaluate((start) => {
    const end = performance.now()
    const t = [start, ...window.ticks.filter((n) => n > start), end],
      gaps = t
        .slice(1)
        .map((v, i) => v - t[i])
        .sort((a, b) => a - b)
    const duration = end - start
    return {
      ms: Math.round(duration),
      fps: +(((t.length - 2) * 1000) / Math.max(1, duration)).toFixed(1),
      p95: Math.round(gaps[Math.floor(0.95 * gaps.length)] ?? 0),
      max: Math.round(gaps.at(-1) ?? 0),
      over100: gaps.filter((ms) => ms > 100.5).length,
      longTask: Math.max(0, ...window.stalls.filter((t) => t[0] > start).map((t) => t[1])),
    }
  }, start)
try {
  await page.goto(BASE + '#adventures')
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === 'menu')
  await page.tap('#audio')
  for (let i = 0; i < +REPEAT; i++)
    for (const route of ROUTES.split(',')) {
      const start = await clock()
      await go(route)
      const load = await stats(start)
      const world = route === 'rpg' || route === 'title'
      if (route === 'title') {
        await page.tap('[data-link=begin]')
        await page.waitForFunction(() => JSON.parse(render_game_to_text()).mode === 'play')
      }
      const t = await clock()
      if (world) await page.keyboard.down('w')
      else if (route === 'leap') await page.touchscreen.tap(228, 348)
      else if (route === 'setu') {
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('Space')
      } else await page.touchscreen.tap(189, 381)
      await sleep(980)
      if (world) {
        await page.keyboard.up('w')
        await page.keyboard.down('b')
      }
      if (route === 'bow') await page.touchscreen.tap(213, 345)
      await sleep(1240)
      if (world) await page.keyboard.up('b')
      const during = await stats(t),
        active = await resources()
      const s = await state()
      if (s.shell === 'play') {
        await page.tap(world ? '[data-button=pause]' : '#pause')
        await page.waitForFunction(() => {
          const s = JSON.parse(render_game_to_text())
          return s.mode === 'pause' || s.shell === 'pause'
        })
        await sleep(150)
        await page.tap(world ? '[data-link=resume]' : '#primary')
        await page.waitForFunction(() => JSON.parse(render_game_to_text()).shell === 'play')
      }
      await sleep(240)
      const restored = await state()
      if (s.shell === 'play') assert.equal(restored.shell, 'play')
      if (route === 'title') {
        await page.keyboard.press('z')
        await page.waitForFunction(() => JSON.parse(render_game_to_text()).mode === 'photo')
        await page.tap('[data-photo=exit]')
        await sleep(100)
      }
      await go('adventures')
      await sleep(153)
      const left = await resources()
      const rows = { i, route, load, during, active, left, mode: restored.mode, picture: restored.picture }
      runs.push(rows)
      console.log(
        route,
        load.ms,
        load.longTask,
        during.fps,
        during.p95,
        during.max,
        during.over100,
        active.Texture,
        left.Texture,
        left.Buffer,
        left.Program,
        left.VertexArray,
      )
      if (!OLD) assert.deepEqual(issues, [])
    }
  if (+REPEAT > 1 && !OLD) assert.deepEqual(runs.at(-1).left, runs[runs.length / +REPEAT - 1].left)
} finally {
  writeFileSync(SAVE + '/result.json', JSON.stringify({ BASE, issues, runs }, null, 2))
  await b.close()
}

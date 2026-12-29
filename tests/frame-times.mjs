// Use the browser clock and actual input. Test-only time steps cannot reveal a stalled display.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {
  BASE = 'http://127.0.0.1:5363/',
  SAVE = 'output/pace/frames',
  DPR = '3',
  W = '393',
  H = '852',
  CPU,
  FORCE,
  DRAG,
  OLD,
  ROUNDS = '1',
} = process.env
mkdirSync(SAVE, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const results = [],
  errors = []
try {
  for (let trial = 0; trial < Number(ROUNDS); trial++) {
    const mobile = Number(W) < 900
    const page = await browser.newPage({
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: +DPR,
      viewport: { width: +W, height: +H },
    })
    page.setDefaultTimeout(95000)
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 354)))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 407))
    })
    const cdp = await page.context().newCDPSession(page)
    if (CPU) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +CPU })
    await page.addInitScript(() => {
      const perf = (window.pace = { ticks: [], draws: 0, long: [], actions: [], changes: [] })
      const gl = WebGL2RenderingContext.prototype
      const draw = gl.drawArrays
      gl.drawArrays = function (...args) {
        perf.draws++
        return draw.apply(this, args)
      }
      const props = HTMLCanvasElement.prototype
      for (const name of ['width', 'height']) {
        const descriptor = Object.getOwnPropertyDescriptor(props, name)
        Object.defineProperty(props, name, {
          ...descriptor,
          set(value) {
            if (this.id === 'world') perf.changes.push([performance.now(), name, value])
            return descriptor.set.call(this, value)
          },
        })
      }
      if (PerformanceObserver.supportedEntryTypes.includes('longtask'))
        new PerformanceObserver((list) => {
          for (const t of list.getEntries()) perf.long.push([t.startTime, t.duration])
        }).observe({ type: 'longtask', buffered: true })
      for (const e of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click'])
        addEventListener(
          e,
          (ev) => {
            const start = ev.timeStamp,
              dispatch = performance.now()
            requestAnimationFrame(() =>
              requestAnimationFrame(() => perf.actions.push({ type: e, start, dispatch, next: performance.now() })),
            )
          },
          true,
        )
      let prior = 0
      const stamp = (now) => {
        // A display callback with no new WebGL work must not count as a game frame.
        if (perf.draws !== prior) perf.ticks.push([now, performance.now(), perf.draws])
        prior = perf.draws
        requestAnimationFrame(stamp)
      }
      requestAnimationFrame(stamp)
    })
    await page.routeWebSocket(/.*/, () => {})
    const state = () => page.evaluate(() => JSON.parse(render_game_to_text()))
    const wait = (mode) =>
      page.waitForFunction((m) => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === m, mode)
    const started = Date.now()
    await page.goto(BASE, { waitUntil: 'domcontentloaded' })
    await wait('title')
    const ms = Date.now() - started
    if (FORCE) await page.keyboard.press('n')
    const load = await page.evaluate(() => {
      const r = performance.getEntriesByType('resource')
      return {
        ready: Math.round(performance.now()),
        bytes: r.reduce((n, r) => n + r.encodedBodySize, 0),
        resources: r.length,
        build: window.pace.long,
        requests: r.map((r) => [new URL(r.name).pathname.split('/').at(-1), Math.round(r.duration), r.encodedBodySize]),
      }
    })
    console.log('loaded', ms, load.resources, load.bytes, 'longest', Math.max(0, ...load.build.map((t) => t[1])))
    const record = { trial, ms, load, samples: [] }
    results.push(record)
    const mark = async (label, operation) => {
      const begin = await page.evaluate(() => ({ start: performance.now(), initial: window.pace.draws }))
      await operation()
      const { frames, draws, long, age, actions, s } = await page.evaluate(({ start, initial }) => {
        const end = performance.now(),
          { ticks, long, actions } = window.pace
        const a = [start, ...ticks.filter((t) => t[1] >= start).map((t) => t[1]), end]
        return {
          frames: a.slice(1).map((t, i) => t - a[i]),
          draws: window.pace.draws - initial,
          age: end - start,
          long: long.filter((t) => t[0] >= start),
          actions: actions.filter((e) => e.start >= start),
          s: JSON.parse(render_game_to_text()),
        }
      }, begin)
      const ordered = frames.slice().sort((a, b) => a - b)
      const q = (f) => Math.round((ordered[Math.ceil(f * ordered.length) - 1] ?? 0) * 10) / 10
      const delay = Math.round(Math.max(0, ...actions.map((e) => e.next - e.start)))
      // Include stalls at both edges. The end boundary is not another frame.
      const fps = +((1000 * (frames.length - 1)) / Math.max(1, age)).toFixed(1)
      const stat = {
        label,
        fps,
        p95: q(0.95),
        max: q(1),
        over50: frames.filter((x) => x > 50.5).length,
        over100: frames.filter((x) => x > 100.5).length,
        over250: frames.filter((x) => x > 250.5).length,
        delay,
        draws,
        age: Math.round(age),
        mode: s.mode,
        action: s.player?.action,
        draw: s.player?.draw,
        quality: s.picture.quality,
        native: s.picture.native,
        width: s.picture.width,
        height: s.picture.height,
      }
      record.samples.push({ stat, long, actions, frames })
      console.log(label, JSON.stringify(stat))
      assert.deepEqual(errors, [])
      return s
    }
    const duration = (ms) => page.waitForTimeout(ms)
    const press = async (selector) => {
      if (mobile) await page.tap(selector)
      else await page.click(selector)
    }
    const idle = await mark('title', () => duration(1500))
    assert.equal(idle.mode, 'title')
    if (!OLD && !FORCE) assert.equal(idle.picture.quality, 'Native')
    await mark('begin', async () => {
      await press('[data-link=begin]')
      await wait('play')
      await duration(2020)
    })
    const move = await mark('walk', async () => {
      await page.keyboard.down('w')
      await duration(1160)
      await page.keyboard.up('w')
      await duration(450)
    })
    assert(move.player.position[2] < -1)
    await mark('aim', async () => {
      await page.keyboard.down('b')
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.draw === 1)
      await duration(280)
    })
    const held = await mark('hold', () => duration(1800))
    assert.equal(held.player.draw, 1)
    await mark('release', async () => {
      await page.keyboard.up('b')
      await duration(820)
    })
    if (DRAG)
      await mark('turn', async () => {
        await page.mouse.move(+W * 0.66, +H * 0.56)
        await page.mouse.down()
        await page.mouse.move(+W * 0.19, +H * 0.54, { steps: 54 })
        await page.mouse.up()
        await duration(640)
      })
    await page.keyboard.press('p')
    await wait('pause')
    await duration(460)
    const before = await state()
    const paused = await mark('pause', () => duration(1120))
    assert.equal(paused.time, before.time)
    if (mobile && !OLD) {
      record.readout = await page.locator('[data-link=resolution] small').innerText()
      assert.match(record.readout, /\d+\.\d fps/)
    }
    await mark('resume', async () => {
      await page.keyboard.press('p')
      await wait('play')
      await duration(680)
    })
    const r = await state()
    assert(r.time > paused.time)
    if (!OLD) assert.equal(record.samples.find((sample) => sample.stat.label === 'pause').stat.draws, 0)
    const allocations = await page.evaluate(() => window.pace.changes.length)
    await mark('resize', async () => {
      await page.evaluate(() => {
        for (let i = 0; i < 8; i++) dispatchEvent(new Event('resize'))
      })
      await duration(630)
    })
    record.changes = await page.evaluate(() => window.pace.changes)
    console.log('buffer writes', record.changes.length)
    if (!OLD) assert.equal(record.changes.length, allocations, 'Repeated resize notifications reset the display')
    if (trial === 0) await page.screenshot({ path: SAVE + '/play.jpg', quality: 90 })
    await page.close()
  }
} finally {
  writeFileSync(SAVE + '/results.json', JSON.stringify({ base: BASE, results, errors }, null, 2))
  await browser.close()
}

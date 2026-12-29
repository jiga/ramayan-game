import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = 'output/epic/checks/marks'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
const faults = []
try {
  for (const [w, h, touch] of [
    [1280, 800, false],
    [390, 844, true],
  ]) {
    const p = await b.newPage({
      viewport: { width: w, height: h },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: touch ? 2 : 1,
      offline: base.startsWith('file:'),
    })
    await p.routeWebSocket(/.*/, () => {})
    p.on('pageerror', (e) => faults.push(e.message.slice(0, 500)))
    p.on('console', (m) => {
      if (m.type() === 'error') faults.push(m.text().slice(0, 700))
    })
    await p.goto(base + '?test#setu')
    await p.waitForFunction(
      () => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'setu',
      null,
      { timeout: 60000 },
    )
    const read = (ms = 0) =>
      p.evaluate((ms) => {
        if (ms) advanceTime(ms)
        return JSON.parse(render_game_to_text())
      }, ms)
    const snap = async (n) => {
      await p.screenshot({ path: out + '/' + w + '-' + n + '.jpg', quality: 96 })
      const raw = await p.evaluate(() => document.querySelector('#world').toDataURL('image/jpeg', 0.98).split(',')[1])
      writeFileSync(out + '/' + w + '-' + n + '-raw.jpg', Buffer.from(raw, 'base64'))
    }
    let s = await read(2080)
    const marked = () => s.stones.filter((t) => t.mark === 'राम').map((t) => t.i)
    const stone = (i) => s.stones.find((t) => t.i === i)
    const turn = async (i, ms = 830) => {
      const { x, y } = stone(i)
      if (touch) await p.touchscreen.tap(x * w, y * h)
      else await p.mouse.click(x * w, y * h)
      s = await read(ms)
    }
    assert.equal(await p.evaluate(() => document.fonts.check('700 480px "Noto Serif Devanagari"', 'राम')), true)
    console.log(w, 'initial', marked())
    assert.deepEqual(marked(), [1, 3, 5, 9])
    await snap('start')
    await turn(6, 30)
    assert.equal(stone(6).mark, null)
    s = await read(770)
    assert.equal(stone(6).mark, 'राम')
    await turn(6)
    assert.equal(stone(6).mark, null)
    for (const i of [6, 6, 6, 2]) await turn(i, 560)
    assert.deepEqual(marked(), [1, 2, 3, 5, 6, 9])
    await snap('almost')
    await turn(8, 540)
    assert.equal(s.phase, 'crossing')
    assert.deepEqual(marked(), [1, 2, 3, 5, 6, 8, 9])
    await snap('solved')
    s = await read(1880)
    await snap('crossing')
    s = await read(8200)
    assert.equal(s.stage, 2)
    assert.deepEqual(marked(), [0, 5, 13])
    for (const i of [1, 2, 2, 7, 12, 14, 9]) await turn(i, 100)
    s = await read(670)
    assert.equal(s.phase, 'crossing')
    assert.equal(marked().length, 9)
    s = await read(11000)
    assert.equal(s.stage, 3)
    // All 15 turns in this layout match a solution in isolation. Together they stop at the second stone.
    for (const i of [0, 2, 4, 4, 4, 6, 7, 7, 8, 8, 9, 9, 10, 10, 10, 11, 11, 12, 13, 14, 14, 14]) await turn(i, 100)
    s = await read(800)
    assert.deepEqual(s.linked, [5, 10])
    assert.deepEqual(marked(), [2, 5, 6, 7, 8, 10, 13, 14])
    await snap('mixed')
    for (const i of [0, 0, 0, 2, 4, 6, 7, 7, 8, 8, 9, 9, 10, 11, 11, 12, 12, 12, 13, 14]) await turn(i, 100)
    s = await read(800)
    assert.deepEqual(marked(), [5])
    const third = touch
      ? [10, 10, 10, 11, 6, 1, 1, 1, 2, 3, 8, 8, 7, 7, 12, 12, 13, 14, 14, 14, 9, 9, 9]
      : [5, 0, 6, 11, 11, 12, 7, 7, 8, 8, 4, 4, 4, 9, 9]
    for (const i of third) await turn(i, 95)
    s = await read(600)
    assert.equal(s.phase, 'crossing')
    assert.deepEqual(
      marked(),
      [...s.linked].sort((a, b) => a - b),
    )
    console.log(w, 'last route', s.linked, marked().length, 'marks')
    await snap('last')
    s = await read(14500)
    assert.equal(s.shell, 'won')
    await p.keyboard.press('r')
    await p.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'setu')
    s = await read(1600)
    assert.deepEqual(marked(), [1, 3, 5, 9])
    assert.equal(s.turns, 0)
    await p.close()
  }
  assert.deepEqual(faults, [])
} finally {
  if (faults.length) console.error(faults)
  await b.close()
}

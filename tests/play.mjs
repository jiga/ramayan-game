// Drive one complete story with mouse and keyboard, then repeat it with touch.
// Only the clock runs faster. Test mode uses the same fixed steps as the frame loop.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const url = (process.env.BASE || pathToFileURL('dist/index.html').href) + '?test#adventures'
const browser = await chromium.launch(
  process.env.CHROME
    ? { channel: 'chrome', args: ['--enable-gpu'] }
    : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
)
const output = 'output/play'
mkdirSync(output, { recursive: true })

async function play(width, height, touch) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    offline: url.startsWith('file:'),
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  if (url.startsWith('file:'))
    page.on('request', (r) => {
      if (r.url().startsWith('http')) errors.push(r.url())
    })
  await page.routeWebSocket(/.*/, () => {})
  const ready = () => page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 })
  const read = (ms = 0) =>
    page.evaluate((ms) => {
      if (ms) advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  const pick = ({ x, y }) =>
    touch ? page.touchscreen.tap(x * width, y * height) : page.mouse.click(x * width, y * height)
  const click = async (id) => {
    if (touch) await page.tap(id)
    else await page.click(id)
    await ready()
  }
  const shot = (id) => page.screenshot({ path: output + '/' + width + '-' + id + '.jpg', quality: 91, type: 'jpeg' })
  const restart = async () => {
    await page.keyboard.press('r')
    await ready()
  }
  try {
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    assert.equal((await read()).mode, 'menu')
    assert.equal(await page.locator('.adventure').count(), 3)
    const covers = page.locator('.adventure img')
    assert.equal(await covers.count(), 3)
    await covers.evaluateAll((images) => Promise.all(images.map((image) => image.decode())))
    await shot('menu')
    await click('#audio')
    assert.equal((await read()).muted, true)
    // A direct chapter still works without the story.
    if (touch) await click('#bow')
    else {
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
      await ready()
    }
    assert.equal((await read()).game, 'bow')
    assert.equal((await read(1200)).started, false)
    await page.keyboard.down('Space')
    await read(900)
    await page.keyboard.press('p')
    await page.keyboard.up('Space')
    const paused = await read()
    assert.equal(paused.shots, 0)
    assert.equal(paused.shell, 'pause')
    assert.equal((await read(4500)).time, paused.time)
    await click('#primary')
    const resumed = await read(3100)
    assert.equal(resumed.started, false)
    assert.equal(resumed.lives, 3)
    assert.equal(resumed.time, 0)
    await pick({ x: 0.5, y: 0.87 })
    assert.equal((await read(24500)).shell, 'lost')
    await click('#leave')
    await click('#journey')
    let s = await read(900)
    assert.equal(s.chapter, 1)
    assert.equal(s.distance, 0)
    await shot('launch')
    if (!touch) {
      await page.keyboard.down('Space')
      s = await read(1700)
      assert(s.skim > 0.8 && s.hero.seaClearance >= 1.05)
      await shot('dive')
      await page.keyboard.up('Space')
      assert((await read(1210)).hero.y > 5)
      s = await read(10600)
      assert(s.hero.touches >= 1)
      assert.equal((await read(48000)).shell, 'lost')
      await click('#primary')
      s = await read(950)
    }
    for (let i = 0; i < 16; i++) {
      const { u, v } = s.next
      await pick({ x: u, y: v })
      s = await read(350)
      if (i === 4) await shot('climb')
      if (i === 7) await shot('rain')
      for (let j = 0; j < 15 && s.passed === i; j++) s = await read(240)
      assert.equal(s.score, i + 1, 'Miss at gate ' + (i + 1) + ' at ' + width)
    }
    s = await read(4000)
    assert.equal(s.shell, 'won')
    assert.equal(s.best, 16)
    assert.equal(s.hero.touches, 0)
    console.log(width, 'Flight', s.best, 'gates in', s.elapsed, 'seconds')
    await shot('arrival')
    await click('#primary')
    s = await read(1750)
    assert.equal(s.chapter, 2)
    await pick(s.stones.find((t) => t.i === 6))
    s = await read(115)
    const spin = s.stones.find((t) => t.i === 6)
    assert(Math.abs(spin.spin) > 0 && spin.angle !== spin.target)
    await restart()
    assert.equal((await read(1750)).turns, 0)
    const solutions = [
      [6, 2, 8],
      [1, 2, 2, 7, 12, 14, 9],
      [5, 0, 6, 11, 11, 12, 7, 7, 8, 8, 4, 4, 4, 9, 9],
    ]
    for (const [level, route] of solutions.entries()) {
      s = await read()
      for (const index of route) {
        await pick(s.stones.find((t) => t.i === index))
        s = await read(440)
      }
      assert.equal(s.phase, 'crossing')
      s = await read(2300)
      await shot('cross' + level)
      s = await read(11000)
    }
    assert.equal(s.shell, 'won')
    assert.equal(s.turns, 25)
    console.log(width, 'Setu', s.stage, 'bridges in', s.turns, 'turns')
    await click('#primary')
    s = await read(440)
    assert.equal(s.chapter, 3)
    for (let i = 0; s.shell === 'play' && i < 210; i++) {
      if (!s.targets.length || s.arrows.length || !s.ready || s.view !== 'bow') {
        s = await read(180)
        continue
      }
      const t = s.targets[0]
      if (touch || t.secondsLeft <= 1.62) await pick(t)
      else {
        await page.mouse.move(t.x * width, t.y * height)
        await page.mouse.down()
        s = await read(820)
        if (!s.shots) await shot('draw')
        await page.mouse.up()
      }
      const beforeShot = s.shots
      s = await read(110)
      for (let tick = 0; s.releasing && tick < 10; tick++) s = await read(30)
      assert.equal(s.shots, beforeShot + 1)
      if (s.shots === 1) {
        assert.equal(s.stopped, 0)
        assert.equal(s.arrows.length, 1)
        assert(s.arrows[0].velocity[2] < -20)
        s = await read(225)
        await shot('arrow')
      }
    }
    assert.equal(s.shell, 'won')
    assert.equal(s.stopped, 18)
    assert.equal(s.lives, 3)
    assert.match(s.dialog, /Three chapters complete/)
    console.log(width, 'Bow', s.stopped, 'stopped with', s.shots, 'arrows')
    await shot('final')
    await click('#primary')
    assert.equal((await read()).chapter, 1)
    await click('#home')
    assert.equal((await read()).mode, 'menu')
    assert.deepEqual(errors, [])
  } finally {
    if (errors.length) console.error(errors)
    await page.close()
  }
}
try {
  await play(1280, 800, false)
  await play(390, 844, true)
} finally {
  await browser.close()
}

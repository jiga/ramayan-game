// Compare direct and reflected light with both the pose and the exposure held fixed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const root = process.env.BASE || pathToFileURL('dist/index.html').href
const dir = process.env.SAVE || 'output/portrait/proof'
mkdirSync(dir, { recursive: true })
const issues = []
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    offline: root.startsWith('file:'),
  })
  page.setDefaultTimeout(90000)
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 450))
  })
  page.on('pageerror', (e) => issues.push(e.message.slice(0, 400)))
  await page.routeWebSocket(/.*/, () => {})
  const state = () => page.evaluate(() => JSON.parse(render_game_to_text()))
  const key = (k) => page.keyboard.press(k)
  const record = async (name) => {
    const shot = await page.evaluate(
      () => document.querySelector('#world').toDataURL('image/jpeg', 0.972).split(',')[1],
    )
    writeFileSync(dir + '/' + name + '.jpg', Buffer.from(shot, 'base64'))
  }
  const frame = (reset = false) =>
    page.evaluate((reset) => {
      const c = document.querySelector('#world')
      const g = document.createElement('canvas')
      g.width = c.width
      g.height = c.height
      const ctx = g.getContext('2d')
      ctx.drawImage(c, 0, 0)
      const rgb = ctx.getImageData(0, 0, g.width, g.height).data
      const before = window.frameBefore
      if (reset) {
        window.frameBefore = rgb
        return null
      }
      let changed = 0,
        delta = 0,
        min = 255,
        max = 0,
        brighter = 0,
        light = 0
      for (let i = 0; i < rgb.length; i += 4) {
        let d = 0
        for (let c = 0; c < 3; c++) {
          const j = i + c
          d += Math.abs(rgb[j] - before[j])
          if (rgb[j] > before[j]) brighter++
          light += rgb[j]
          delta += Math.abs(rgb[j] - before[j])
        }
        if (d) changed++
        min = Math.min(min, rgb[i])
        max = Math.max(max, rgb[i])
      }
      return { min, max, delta, changed, brighter, average: light / (rgb.length * 0.75) }
    }, reset)
  for (const id of (process.env.CHAPTERS || 'bow setu leap').split(' ')) {
    await page.goto(root + '?test#' + id)
    await page.waitForFunction((id) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === id, id)
    await key('m')
    await page.evaluate(() => advanceTime(1534))
    const first = await state()
    const { width, height, native, bounce } = first.picture
    assert(native && width === 3840 && height === 2160 && bounce === 1, JSON.stringify(first.picture))
    await record(id + '-4k')
    if (id === 'bow') {
      await frame(true)
      await key('z')
      const close = await state()
      assert(close.zoom > 1.8)
      assert.deepEqual(close.bow, first.bow)
      assert.deepEqual(close.camera, first.camera)
      assert.equal(close.shots, 0)
      await record('Rama-close')
      await key('z')
      assert.equal((await state()).zoom, 1)
      const restored = await frame()
      console.log('Close-up returned to full draw', restored)
      assert.equal(restored.changed, 0, 'Camera inspection must preserve the original pose')
      await key('c')
      assert.equal((await state()).framing, 'shoulder')
      await key('c')
      assert.equal((await state()).framing, 'side')
      assert.equal((await frame()).changed, 0, 'The two cameras must share the same pose')
    }
    await key('p')
    assert.equal((await state()).shell, 'pause')
    assert.equal(await page.locator('#dimensions').innerText(), '3840 × 2160')
    await page.locator('#resolution').click()
    const fast = await state()
    assert.equal(fast.picture.native, false)
    assert(fast.picture.width * fast.picture.height <= 3200000)
    await page.locator('#resolution').click()
    assert.deepEqual((await state()).picture, first.picture)
    await page.locator('#bounce').click()
    assert.equal((await state()).picture.bounce, 0)
    await page.locator('#primary').click()
    await frame(true)
    await record(id + '-direct')
    await key('g')
    const on = await frame()
    const samePose = await state()
    assert.equal(samePose.picture.bounce, 1)
    assert.deepEqual(samePose.camera, first.camera)
    assert.equal(samePose.wallTime, first.wallTime)
    assert.equal(samePose.time, first.time)
    assert.equal(samePose.shots, first.shots)
    assert.deepEqual(samePose.bow, first.bow)
    await key('g')
    const again = await frame()
    console.log(id, 'pixels', width, height, 'fast', fast.picture, 'bounce', on, 'repeat', again)
    assert(on.max > 120 && on.average > 4 && on.average < 236)
    assert(on.changed > 1000 && on.delta > 10000, 'Check the bounced light')
    assert(again.delta < Math.min(on.delta * 0.001, 250), 'The identical view changed')
    if (id === 'bow') {
      // A restart must preserve the preference without changing the reflections in either view.
      await key('r')
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'bow')
      await page.evaluate(() => advanceTime(1534))
      assert.equal((await state()).picture.bounce, 0)
      const restarted = await frame()
      console.log('Restart with indirect light off', restarted)
      assert.equal(restarted.changed, 0)
    }
    await key('g')
    await key('n')
    assert.equal((await state()).picture.native, false)
    await key('n')
    assert.equal((await state()).picture.native, true)
  }
  await key('p')
  for (const [width, height] of [
    [1440, 900],
    [320, 568],
    [390, 844],
    [460, 320],
    [581, 315],
    [753, 402],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => dispatchEvent(new Event('resize')))
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const result = await page.evaluate(() => {
      const panel = document.querySelector('#panel')
      const b = panel.getBoundingClientRect()
      const buttons = [...panel.querySelectorAll('button:not([hidden])')]
      const inside = b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 0.1 && b.bottom <= innerHeight + 0.1
      return [
        inside,
        buttons.every((a) => a.clientWidth >= a.scrollWidth && a.clientHeight >= a.scrollHeight),
        [b.left, b.top, b.right, b.bottom],
      ]
    })
    if (!result[0] || !result[1]) issues.push([width, height, result])
    await page.screenshot({ path: dir + '/picture-' + width + '.jpg', type: 'jpeg', quality: 90, scale: 'css' })
  }
  await page.locator('#leave').click()
  assert.equal((await state()).mode, 'menu')
  assert.deepEqual(await page.locator('#world').evaluate((c) => [c.width, c.height]), [1, 1])
  assert.deepEqual(issues, [])
} finally {
  if (issues.length) console.log(issues)
  await browser.close()
}

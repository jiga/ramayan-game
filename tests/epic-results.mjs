// Win the opening level, then typeset every possible outcome in that same panel.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { episodes } from '../src/epic/books.ts'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/epic/checks/outcomes'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ viewport: { width: 752, height: 992 }, offline: base.startsWith('file:') })
  const faults = []
  page.on('pageerror', (e) => faults.push(e.message.slice(0, 320)))
  page.on('console', (m) => {
    if (m.type() === 'error') faults.push(m.text().slice(0, 500))
  })
  await page.routeWebSocket(/.*/, () => {})
  page.setDefaultTimeout(50000)
  await page.goto(base + '?test#epic/birth')
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'birth')
  await page.keyboard.press('m')
  const tick = (ms) =>
    page.evaluate((ms) => {
      advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  let s = await tick(1750)
  for (let i = 0; i < 133 && !s.finished; i++) {
    if (s.target >= 0 && !s.lamps[s.target].on && s.launch) await page.keyboard.press('Space')
    s = await tick(169)
  }
  assert.equal((await tick(5500)).shell, 'won')
  const cases = episodes.map((level, i) => [
    level.title,
    level.outcome,
    episodes[i + 1] ? 'Next · ' + episodes[i + 1].title : 'Seven books',
    i === 69 ? 'All adventures' : 'All levels',
  ])
  let count = 0
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [460, 320],
    [482, 330],
    [556, 375],
    [581, 315],
    [640, 360],
    [640, 640],
    [740, 390],
    [752, 992],
    [844, 390],
    [912, 493],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction((width) => document.querySelector('#world').clientWidth === width, width)
    const { errors, top } = await page.evaluate(async (cases) => {
      await document.fonts.ready
      const parts = ['result', 'description', 'primary', 'leave', 'retry'].map((id) => document.getElementById(id))
      const credits = document.querySelector('#panel [data-credits]')
      const initial = parts.map((el) => el.textContent)
      const errors = []
      let top = 1
      for (const [i, words] of cases.entries()) {
        words.forEach((s, j) => (parts[j].textContent = s))
        const rect = parts.map((el) => el.getBoundingClientRect())
        const c = credits.getBoundingClientRect()
        if (document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2) !== credits)
          errors.push([i + 1, 'credits blocked'])
        if (rect.some((r) => c.bottom > r.top && r.bottom > c.top && c.left < r.right && r.left < c.right))
          errors.push([i + 1, 'credits overlap'])
        top = Math.min(top, rect[0].y / innerHeight)
        rect.forEach((r, j) => {
          if (
            r.left < 0 ||
            r.right > innerWidth + 1 ||
            r.top < 0 ||
            r.bottom > innerHeight + 1 ||
            parts[j].scrollWidth > parts[j].clientWidth + 1
          )
            errors.push([i + 1, parts[j].id, 'overflow'])
          if (j < 2 && r.bottom > rect[j + 1].top + 1) errors.push([i + 1, parts[j].id, 'overlap'])
        })
        if (innerWidth > innerHeight && innerHeight <= 510 && Math.abs(rect[2].top - rect[4].top) > 1)
          errors.push([i + 1, 'separate rows'])
      }
      initial.forEach((s, i) => (parts[i].textContent = s))
      return { errors, top }
    }, cases)
    count += cases.length
    if (errors.length) faults.push({ width, height, total: errors.length, sample: errors.slice(0, 3) })
    console.log(
      width + 'x' + height,
      Math.round(top * 1000) / 10 + '% minimum scene area above text',
      errors.length,
      'errors',
    )
    if ([320, 390, 460, 640, 752, 844, 1280].includes(width)) {
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await page.screenshot({ path: out + '/' + width + 'x' + height + '.jpg', quality: 90 })
    }
  }
  assert.deepEqual(faults, [])
  console.log('PASS', count, 'result panels')
} finally {
  await browser.close()
}

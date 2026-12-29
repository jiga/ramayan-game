import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/sixty/animation/screen'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-angle=metal',
    '--enable-gpu',
    '--mute-audio',
    '--disable-gpu-shader-disk-cache',
    '--disk-cache-size=1048576',
  ],
})
const errors = [],
  clips = new Set()
try {
  const p = await b.newPage({
    offline: base.startsWith('file:'),
    viewport: { width: 393, height: 793 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  })
  p.setDefaultTimeout(35000)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 194)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  p.on('request', (r) => {
    if (r.url().endsWith('.mp4')) clips.add(r.url())
  })
  await p.routeWebSocket(/.*/, () => {})
  await p.goto(base + '?test#title')
  await p.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === 'title')
  await p.evaluate(() => advanceTime(1400))
  assert.equal(clips.size, 0)
  await p.tap('[data-credits]:visible')
  const pause = p.locator('#credit-motion')
  const movie = p.locator('#credits video')
  const wait = async (w) =>
    p.waitForFunction((w) => {
      const v = document.querySelector('#credits video')
      return v?.videoWidth === w && !v.hidden && v.currentTime > 0.08 && !v.paused
    }, w)
  const photo = async (label) => {
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await p.screenshot({ path: out + '/' + label + '.jpg', type: 'jpeg', quality: 94, scale: 'css' })
  }
  await wait(1178)
  const ms = () => movie.evaluate((v) => v.currentTime)
  await p.evaluate(() => (window.film = document.querySelector('#credits video')))
  assert.deepEqual(
    await movie.evaluate((v) => [v.muted, v.playsInline, v.loop, v.videoHeight, Math.round(v.duration * 60)]),
    [true, true, true, 1584, 365],
  )
  if (!base.startsWith('file:')) assert.equal(clips.size, 1)
  assert.equal(await pause.getAttribute('aria-label'), 'Pause animation')
  await photo('anchor')
  await movie.evaluate((v) => (v.currentTime = 2.42))
  await p.waitForTimeout(120)
  await pause.tap()
  const held = await ms()
  await photo('released')
  await p.waitForTimeout(260)
  assert.equal(held, await ms())
  assert.equal(await pause.getAttribute('aria-label'), 'Play animation')
  // Rotate twice while paused. The first crop is still decoded and must reappear.
  await p.setViewportSize({ width: 844, height: 390 })
  await p.waitForFunction(() => film.hidden && document.querySelector('.credit-banner img').naturalWidth === 1600)
  await p.setViewportSize({ width: 393, height: 793 })
  await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  assert.equal(await movie.evaluate((v) => v.hidden), false, 'A paused frame disappeared after two rotations')
  assert.equal(await ms(), held)
  await pause.tap()
  await movie.evaluate((v) => (v.currentTime = v.duration - 0.2))
  await p.waitForFunction(() => film.currentTime < 0.9 && !film.paused)
  await p.tap('#credit-more')
  await p.waitForFunction(() => film.paused)
  assert.equal(await pause.isVisible(), false)
  await p.tap('#credits [aria-label=Back]')
  await wait(1178)
  for (const [width, height, w] of [
    [844, 390, 1600],
    [1366, 768, 1600],
    [768, 1024, 1178],
    [320, 568, 1178],
    [460, 320, 1178],
    [568, 320, 1600],
    [393, 793, 1178],
  ]) {
    await p.setViewportSize({ width, height })
    await wait(w)
    await movie.evaluate((v) => (v.currentTime = 0.3))
    await p.waitForTimeout(120)
    await photo('view-' + width)
    const fit = await p.evaluate(() => {
      const c = document.getElementById('credit-cover'),
        f = document.getElementById('credit-more').getBoundingClientRect(),
        a = document.getElementById('credit-advisory').getBoundingClientRect()
      return [
        c.scrollHeight <= c.clientHeight + 1,
        c.scrollWidth <= c.clientWidth + 1,
        f.bottom <= innerHeight + 1,
        a.height > 0 && a.top > 0 && a.bottom < f.top,
      ]
    })
    assert(fit.every(Boolean), width + ' ' + fit)
  }
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => !film.isConnected && film.paused && !film.getAttribute('src'))
  console.log('PASS two 60 fps crops, release, pause, loop, sources, rotation and decoder cleanup')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.tap('[data-credits]:visible')
  await p.waitForSelector('#credits[open]')
  assert.equal(await movie.getAttribute('src'), null)
  assert.equal(await pause.getAttribute('aria-label'), 'Play animation')
  await p.locator('.credit-banner img').evaluate((i) => i.decode())
  await pause.tap()
  await wait(1178)
  await p.tap('#credits [aria-label=Back]')
  if (!base.startsWith('file:')) {
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    const pattern = '**/*.mp4'
    await p.route(pattern, (route) => route.fulfill({ contentType: 'video/mp4', body: 'invalid movie' }))
    await p.tap('[data-credits]:visible')
    await p.waitForFunction(() => document.querySelector('#credits video')?.error)
    assert.equal(await movie.isVisible(), false)
    assert.equal(await pause.getAttribute('aria-label'), 'Play animation')
    await p.unroute(pattern)
    await pause.tap()
    await wait(1178)
    await p.tap('#credits [aria-label=Back]')
    console.log('PASS failed movie keeps the still and retries on a tap')
  }
  assert.deepEqual(errors, [])
  console.log('PASS reduced motion uses the poster until a tap')
} finally {
  await b.close()
}

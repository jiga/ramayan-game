import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
const base = pathToFileURL('dist/index.html').href
const errors = []
p.setDefaultTimeout(60000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 400))
})
const state = (ms) =>
  p.evaluate((ms) => {
    if (ms) advanceTime(ms)
    return JSON.parse(render_game_to_text())
  }, ms)
const ready = async (url, game) => {
  await p.goto(base + url)
  await p.waitForFunction((game) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === game, game)
  await p.keyboard.press('m')
}
const out = 'output/third/verified'
mkdirSync(out, { recursive: true })
try {
  // An opening camera move must not turn an intentional left drag into a tap.
  await ready('?test#setu', 'setu')
  let s = await state(1150)
  const start = s.stones.find((t) => t.i === 6)
  await p.mouse.move(start.x * 1280, start.y * 720)
  await p.mouse.down()
  await p.mouse.move(start.x * 1280 - 110, start.y * 720)
  s = await state(150)
  assert(s.dragging)
  await p.mouse.up()
  s = await state(1000)
  assert.equal(s.turns, 1)
  const moved = s.stones.find((t) => t.i === 6)
  assert(moved.target < start.target)
  console.log('First drag', start.target, moved.target)
  await p.screenshot({ path: out + '/reverse.jpg', type: 'jpeg', quality: 92 })

  // With fewer simulation ticks than screen refreshes, a repeated frame must
  // retain the last valid motion field. Count every pixel on a small sample grid.
  await p.setViewportSize({ width: 390, height: 844 })
  await ready('?lab=motion&slow=1#leap', 'leap')
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => JSON.parse(render_game_to_text()).elapsed > 0.5)
  const frames = await p.evaluate(async () => {
    const src = document.getElementById('world')
    const temp = document.createElement('canvas')
    temp.width = 80
    temp.height = 125
    const ctx = temp.getContext('2d', { willReadFrequently: true })
    const samples = []
    // Snapshot the displayed canvas through a video stream. Each presented
    // image is read after composition, even when the browser discards the draw buffer.
    const stream = src.captureStream(60)
    const video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    await video.play()
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => requestAnimationFrame(r))
      ctx.drawImage(video, 0, 0, temp.width, temp.height)
      const pixels = ctx.getImageData(0, 0, temp.width, temp.height).data
      let mobile = 0
      for (let j = 0; j < pixels.length; j += 4) if (Math.abs(pixels[j] - pixels[j + 1]) > 1) mobile++
      samples.push(mobile)
    }
    stream.getTracks().forEach((t) => t.stop())
    return samples
  })
  console.log('Camera motion, colored pixels in 30 samples', frames)
  assert(frames.every((n) => n > 0))
  await p.screenshot({ path: out + '/motion.jpg', type: 'jpeg', quality: 92 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.setViewportSize({ width: 1280, height: 720 })
  await ready('?test#bow', 'bow')
  s = await state(300)
  await p.mouse.move(s.targets[0].x * 1280, s.targets[0].y * 720)
  await p.mouse.down()
  await state(850)
  await p.mouse.up()
  s = await state(310)
  assert.equal(s.view, 'bow')
  await state(3600)
  assert.equal((await state()).view, 'bow')
  assert.deepEqual(errors, [])
  console.log('Reduced motion stays at the bow. No browser errors.')
} finally {
  await browser.close()
}

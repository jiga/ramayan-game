// Monitor the real media elements. Browser-level mute keeps the test silent on the Mac.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
const root = process.env.BASE || pathToFileURL('dist/index.html').href
const offline = root.startsWith('file:')
const b = await chromium.launch({
  channel: 'chrome',
  args: [
    '--mute-audio',
    '--enable-gpu',
    '--use-angle=metal',
    '--disk-cache-size=1572864',
    '--autoplay-policy=user-gesture-required',
  ],
})
const problems = []
try {
  const p = await b.newPage({ viewport: { width: 393, height: 793 }, isMobile: true, hasTouch: true, offline })
  p.setDefaultTimeout(32000)
  p.on('pageerror', (e) => problems.push(e.message.slice(0, 191)))
  p.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(0, 171))
  })
  await p.routeWebSocket(/.*/, () => {})
  await p.addInitScript((locked) => {
    window.loops = new Set()
    const levels = new WeakMap()
    if (locked) {
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set() {} })
      const wire = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (target, ...rest) {
        if (this instanceof MediaElementAudioSourceNode && target instanceof GainNode)
          levels.set(this.mediaElement, target)
        return wire.call(this, target, ...rest)
      }
    }
    window.level = (a) => levels.get(a)?.gain.value ?? a.volume
    const start = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement && this.loop) loops.add(this)
      return start.apply(this, arguments)
    }
  }, process.env.LOCKED_VOLUME === '1')
  const wait = (mode) =>
    p.waitForFunction((mode) => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === mode, mode)
  const meter = () =>
    p.evaluate(() =>
      [...loops].map((a) => ({
        name: a.src.startsWith('data:') ? 'local' : a.src.split('/').pop(),
        time: +a.currentTime.toFixed(2),
        volume: window.level(a),
        paused: a.paused,
      })),
    )
  const score = async (playing) => {
    await p.waitForFunction(
      (v) =>
        [...loops].filter((a) => !a.paused).length === (v ? 1 : 0) &&
        (!v || [...loops].some((a) => !a.paused && a.currentTime > 0.15 && Math.abs(window.level(a) - v) < 0.0001)),
      playing,
      { timeout: 10000 },
    )
    const samples = await meter()
    const live = samples.filter((x) => !x.paused)
    if (!playing) return
    assert.equal(live.length, 1)
    return live[0]
  }
  const credit = p.locator('[data-credits]:visible')
  const pauseMusic = p.locator('#credit-music')
  const close = async () => {
    await p.locator('#credits button[aria-label=Back]').tap()
    await p.waitForSelector('#credits', { state: 'hidden' })
  }
  await p.goto(root + '?test#title')
  await wait('title')
  assert.equal(await credit.innerText(), 'Credits')
  const placement = await credit.evaluate((btn) => ({
    last: btn === btn.parentElement.lastElementChild,
    prev: btn.previousElementSibling.dataset.link,
    tool: !!btn.closest('#tools'),
  }))
  assert.deepEqual(placement, { last: true, prev: 'help', tool: false })
  await credit.tap()
  const first = await score(0.27)
  assert.equal(await pauseMusic.getAttribute('aria-label'), 'Mute music')
  if (!offline) assert.match(first.name, /^dawn[-.]/)
  await p.tap('#credit-more')
  await p.waitForTimeout(520)
  const second = await score(0.27)
  assert.equal(first.name, second.name)
  assert(second.time > first.time + 0.3)
  await p.evaluate(() => {
    const audio = [...loops].find((a) => !a.paused)
    if (!audio.loop || !Number.isFinite(audio.duration)) throw Error('Missing credits loop')
    audio.currentTime = audio.duration - 0.28
  })
  await p.waitForFunction(
    () => [...loops].some((a) => !a.paused && a.currentTime > 0.05 && a.currentTime < 1.8),
    undefined,
    { timeout: 4500 },
  )
  async function appSwitch() {
    // Exercise the same events as a switch to Safari and back.
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await score(0)
    await p.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await score(0.27)
  }
  await appSwitch()
  await p.keyboard.press('Escape')
  await pauseMusic.tap()
  await score(0)
  assert.equal(await pauseMusic.getAttribute('aria-label'), 'Play music')
  await close()
  await p.waitForFunction(() => JSON.parse(render_game_to_text()).muted)
  await credit.tap()
  await p.waitForTimeout(400)
  await score(0)
  await pauseMusic.tap()
  await score(0.27)
  await close()
  await p.waitForTimeout(180)
  await score(0)
  await p.tap('[data-link=begin]')
  await wait('play')
  await p.evaluate(() => advanceTime(1800))
  const adventure = await score(0.43)
  await p.tap('[data-button=pause]')
  await wait('pause')
  await credit.tap()
  const again = await score(0.27)
  assert.equal(first.name, again.name)
  await appSwitch()
  await p.keyboard.press('m')
  await score(0)
  await p.keyboard.press('m')
  await score(0.27)
  await close()
  const restored = await score(0.43)
  assert.equal(restored.name, adventure.name)
  assert(restored.time >= adventure.time)
  await p.tap('[data-link=resume]')
  await wait('play')
  assert.equal(await credit.count(), 0)
  console.log(
    'PASS final title choice, looping audio, sources, mute, re-entry, pause and restored chapter',
    first,
    second,
    restored,
  )
  await p.goto(root + '#credits')
  await p.waitForSelector('#credits[open]')
  await p.waitForTimeout(900)
  if ((await pauseMusic.getAttribute('aria-label')) === 'Play music') await pauseMusic.tap()
  await score(0.27)
  await close()
  await p.waitForTimeout(220)
  await score(0)
  assert.deepEqual(problems, [])
  console.log('PASS direct link and sound button')
} finally {
  await b.close()
}

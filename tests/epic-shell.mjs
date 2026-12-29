// Exercise browser history, keyboard, sound and shared progress through the public game.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 752, height: 992 }, offline: base.startsWith('file:') })
  context.setDefaultTimeout(45000)
  await context.routeWebSocket(/.*/, () => {})
  await context.addInitScript(() => {
    window.windGains = []
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (node, ...args) {
      if (this instanceof BiquadFilterNode && node instanceof GainNode && Math.abs(this.Q.value - 0.69) < 0.0001)
        windGains.push(node.gain)
      return connect.call(this, node, ...args)
    }
    const AudioElement = window.Audio
    window.playlist = []
    window.Audio = class extends AudioElement {
      constructor(...args) {
        super(...args)
        playlist.push(this)
      }
    }
    const write = Storage.prototype.setItem
    window.writes = 0
    Storage.prototype.setItem = function (key, ...rest) {
      if (key === 'ramayan.books.v1') window.writes++
      return write.call(this, key, ...rest)
    }
  })
  async function tab() {
    const p = await context.newPage()
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 400)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 400))
    })
    await p.goto(base + '?test#adventures')
    await p.click('#open-epic')
    await p.waitForSelector('#epic')
    await p.locator('#picture-book').evaluate((image) => image.decode())
    return p
  }
  const older = await tab(),
    p = await tab()
  const read = (ms = 0, page = p) =>
    page.evaluate((ms) => {
      if (ms) advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  const ready = (id, page = p) =>
    page.waitForFunction((id) => {
      const s = JSON.parse(render_game_to_text())
      return (s.shell === 'play' && s.game === id) || s.mode === id
    }, id)
  const cue = async (seconds) => {
    await p.waitForFunction(
      (seconds) => {
        const audible = playlist.filter((a) => !a.paused)
        return seconds === 0
          ? audible.length === 0
          : audible.length === 1 &&
              audible[0].loop &&
              Math.abs(audible[0].volume - 0.43) < 0.001 &&
              Math.abs(audible[0].duration - seconds) < 0.12 &&
              audible[0].currentTime > 0
      },
      seconds,
      { timeout: 8000 },
    )
  }
  const key = (k) => p.keyboard.press(k)
  const click = (sel) => p.click(sel)
  const select = (id) => click('.level[data-level=' + id + ']')
  const jump = async (id, page = p) => {
    await page.evaluate((i) => (location.hash = 'epic/' + i), id)
    await ready(id, page)
  }
  assert.equal((await read()).selected, 'birth')
  await p.focus('.level[data-level=birth]')
  await key('Tab')
  await key('Enter')
  assert.equal((await read()).selected, 'training')
  await key('Enter')
  await ready('training')
  await cue(61)
  await p.goBack()
  await ready('library')
  assert.equal((await read()).selected, 'training')
  await p.goForward()
  await ready('training')
  await click('#home')
  await ready('library')
  await p.goBack()
  await ready('menu')
  await p.goForward()
  await ready('library')
  console.log('PASS Tab, Enter, Back and Forward')
  await select('shiva')
  await click('#read')
  await ready('shiva')
  await p.keyboard.down('Enter')
  assert.equal((await read(410)).pressed, true)
  await key('Space')
  assert.equal((await read(80)).pressed, true)
  assert.equal((await read()).attempt, 0)
  await key('p')
  await p.keyboard.up('Enter')
  const paused = await read(1200)
  assert.equal(paused.shell, 'pause')
  assert(!paused.pressed)
  assert.equal(paused.attempt, 0)
  await key('p')
  assert.equal((await read()).shell, 'play')
  await key('m')
  await cue(0)
  await click('#home')
  await ready('library')
  await select('birth')
  await click('#read')
  await ready('birth')
  await cue(0)
  await key('m')
  await cue(61)
  console.log('PASS Pause cancels a held draw. Mute persists across level changes.')
  let s = await read(2040)
  await key('Space')
  for (let i = 0; i < 91 && !s.finished; i++) {
    s = await read(157)
    if (s.launch && s.target >= 0 && !s.lamps[s.target].on) await key('Space')
  }
  s = await read(5400)
  assert.equal(s.shell, 'won')
  await older.waitForFunction(() => JSON.parse(render_game_to_text()).completed?.includes('birth'))
  await older.bringToFront()
  await jump('kabandha', older)
  let k = await read(710, older)
  for (let i = 0; i < 4 && !k.result; i++) {
    const { x, y } = k.targets[0]
    await older.mouse.move(x * 752, y * 992)
    await older.mouse.down()
    await read(1030, older)
    await older.mouse.up()
    k = await read(350, older)
  }
  k = await read(3700, older)
  assert.equal(k.shell, 'won')
  assert.equal(k.episode.completed, 2)
  const saved = await older.evaluate(() => writes)
  await older.focus('#retry')
  await older.setViewportSize({ width: 992, height: 752 })
  await older.waitForFunction(() => world.clientWidth === 992)
  assert.equal(await older.evaluate(() => document.activeElement.id), 'retry')
  assert.equal(await older.evaluate(() => writes), saved)
  await p.bringToFront()
  await p.waitForFunction(() => JSON.parse(render_game_to_text()).episode.completed === 2)
  await p.reload()
  await ready('birth')
  assert.equal((await read()).episode.completed, 2)
  console.log('PASS Two real tabs kept both wins through a reload. Resize preserved focus with no repeat save.')
  await older.close()
  await p.evaluate(() => {
    location.hash = 'epic/bow'
  })
  await p.waitForFunction(() => document.body.dataset.game === 'bow')
  await jump('shiva')
  await read(1900)
  await cue(0)
  await key('Shift')
  await cue(61)
  assert.equal((await read()).hud.goal, 'Lift the bow')
  assert.equal(await p.locator('#world').evaluate((el) => el.style.cursor), '')
  await jump('kabandha')
  await cue(59.25)
  await p.evaluate(() => {
    location.hash = 'setu'
  })
  await ready('setu')
  await cue(64)
  await jump('bow')
  await read(1100)
  assert.equal(await p.locator('#world').evaluate((el) => el.style.cursor), 'none')
  await p.evaluate(() => {
    location.hash = 'leap'
  })
  await ready('leap')
  await key('Space')
  await read(1540)
  await p.waitForFunction(() => windGains.some((g) => g.value > 0.0001), null, { timeout: 5000 })
  await key('m')
  await cue(0)
  await click('#home')
  await ready('menu')
  await key('m')
  await cue(64)
  await p.waitForFunction(() => windGains.length >= 2 && windGains.every((g) => g.value === 0), null, { timeout: 3000 })
  console.log('PASS The flight sound stopped after mute, Home and unmute.')
  console.log('PASS Rapid navigation kept the right objective. All three tracks played alone and muted.')
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}

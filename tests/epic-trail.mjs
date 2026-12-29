// Drive the public controls. The game clock advances at the same 120 Hz as live play.
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'

const path = 'output/epic/trail/play'
mkdirSync(path, { recursive: true })
const url = (process.env.BASE || pathToFileURL('dist/index.html').href) + '?test#epic/'
const ids = process.argv.slice(2)
if (!ids.length)
  ids.push(
    'exile',
    'horse',
    'chitrakuta',
    'bharata',
    'panchavati',
    'deer',
    'trail',
    'shabari',
    'pampa',
    'search',
    'sampati',
    'lanka',
    'ashoka',
    'nikumbhila',
  )
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })

async function play(id, touch) {
  const width = touch ? 390 : 944,
    height = touch ? 844 : 548
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    offline: url.startsWith('file:'),
  })
  await page.routeWebSocket(/.*/, () => {})
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text())
      console.error(e.text())
    }
  })
  const read = (ms = 0) =>
    page.evaluate((ms) => {
      if (ms) advanceTime(ms)
      return JSON.parse(render_game_to_text())
    }, ms)
  const hold = async (down) => {
    if (touch) await drag(down ? 'Start' : 'End', 0.5)
    else if (down) await key.down('ArrowUp')
    else await key.up('ArrowUp')
  }
  const shot = (tag) => page.screenshot({ path: path + '/' + id + '-' + width + '-' + tag + '.jpg', quality: 91 })
  const ready = () =>
    page.waitForFunction(
      (id) =>
        window.render_game_to_text &&
        JSON.parse(window.render_game_to_text()).trailId === id &&
        JSON.parse(window.render_game_to_text()).shell === 'play',
      id,
      { timeout: 60000 },
    )
  const session = await page.context().newCDPSession(page)
  const drag = async (type, x, y = 0.71) => {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: type === 'End' ? [] : [{ x: x * width, y: y * height }],
    })
    if (type === 'Move')
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  }
  const key = page.keyboard
  const tap = ({ x, y }) =>
    touch ? page.touchscreen.tap(x * width, y * height) : page.mouse.click(x * width, y * height)
  async function choose(i, s) {
    const target = s.targets[i]
    assert(target.x > 0.025 && target.x < 0.975)
    assert(target.y > 0.1 && target.y < 0.91)
    if (touch) return tap(target)
    let selected = s.selected
    if (selected === -1 || s.targets.length === 2) {
      await key.press(i === s.targets.length - 1 ? 'ArrowRight' : 'ArrowLeft')
      selected = (await read()).selected
    }
    for (let j = 0; j < s.targets.length && selected !== i; j++) {
      await key.press('ArrowRight')
      selected = (await read()).selected
    }
    assert.equal(selected, i)
    await key.press('Space')
  }
  try {
    await page.goto(url + id)
    await ready()
    const initial = await read()
    assert.equal(initial.game, id)
    assert.equal(initial.shell, 'play')
    await key.press('p')
    const paused = await read(15100)
    assert.equal(paused.shell, 'pause')
    assert.equal(paused.elapsed, 0)
    await key.press('p')
    let state = await read(12650)
    assert.equal(state.shell, 'play')
    assert.equal(state.elapsed, 0)
    assert.equal(state.started, false)
    await shot('ready')
    if (['ashoka', 'exile', 'deer'].includes(id)) {
      const driving = id === 'exile',
        hunt = id === 'deer'
      const interval = driving ? 117 : hunt ? 207 : 135
      const threshold = driving ? 0.52 : hunt ? 0.28 : 0.24
      await hold(true)
      let side = ''
      for (let i = 0; i < 160 && !state.done; i++) {
        const cart = state.carts?.find((c) => c.s >= state.player.s - 4.78)
        const steer = cart ? -Math.sign(cart.x) * 1.98 : 0
        const x = driving ? steer : hunt ? state.trackX : state.flowerX
        const dx = x - state.player.x
        if (touch) await drag('Move', 0.5 + x / (driving ? 7.8 : 5.3))
        else {
          const next = dx < -threshold ? 'ArrowLeft' : dx > threshold ? 'ArrowRight' : ''
          if (next !== side) {
            if (side) await key.up(side)
            if (next) await key.down(next)
            side = next
          }
        }
        state = await read(interval)
        if (hunt) assert(state.stag.screen.x > 0.02 && state.stag.screen.x < 0.98)
        if (i === 17) await shot(driving ? 'pass' : hunt ? 'pursuit' : 'flowers')
        if (i === 85 && driving) await shot('forest')
      }
      if (side) await key.up(side)
      await hold(false)
      assert.equal(state.player.s, state.end)
      if (hunt) assert(state.stag.gap <= 5)
      else assert.equal(state.chances, 3)
    }
    if (id === 'horse') {
      const jump = () => (touch ? tap({ x: 0.46, y: 0.63 }) : key.press('Space'))
      await jump()
      for (let i = 0; i < state.count; i++) {
        for (let j = 0; j < 26 && !(state.logs[0]?.gap < 4.62 && state.logs[0]?.gap > 3.4); j++) state = await read(120)
        assert.equal(state.hud.hint, 'Jump')
        await jump()
        state = await read(125)
        await jump()
        state = await read(392)
        assert.equal(state.jumps, i + 1)
        assert(state.height > 1.21 && state.height < 1.24)
        assert(state.feet.every((p) => p.height > state.height))
        if (i === 2) await shot('air')
        state = await read(679)
        assert.equal(state.height, 0)
        assert.equal(state.health, 3)
      }
      state = await read(1085)
      assert.equal(state.cleared, state.count)
    }
    if (['lanka', 'nikumbhila', 'sampati'].includes(id)) {
      let moving = false,
        waits = 0
      const climb = id === 'sampati'
      for (let i = 0; i < 200 && !state.done; i++) {
        const s = state.player.s
        let go
        if (climb) go = !state.rocks.some((f) => !f.hit && f.s - s > 1.1 && f.s - s < 4.25 && f.x > -3.67 && f.x < 0.71)
        else {
          const lamp = state.lights.find((l) => l.s - s > 1.04)
          go = !lamp || lamp.s - s >= 2.1 || (lamp.x * lamp.vx > 0 && Math.abs(lamp.x) > 0.91 && Math.abs(lamp.x) < 2.2)
        }
        if (go !== moving) {
          await hold(go)
          moving = go
          if (!go) waits++
        }
        state = await read(150)
        if (i === 5) await shot(climb ? 'rock' : 'light')
      }
      if (moving) await hold(false)
      assert(waits > 0)
      assert.equal(climb ? state.health : state.chances, 3)
      assert.equal(state.player.s, state.end)
    }
    if (id === 'search') {
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 56 && !(state.phase === 'show' && state.clock < 0.59); k++) state = await read(218)
        const pattern = []
        let prev = -1
        for (let k = 0; k < 38 && state.phase !== 'repeat'; k++) {
          state = await read(184)
          if (prev !== state.lit && state.lit !== -1) {
            pattern.push(state.lit)
            if (i === 0 && pattern.length === 2) await shot('lit')
          }
          prev = state.lit
        }
        assert.equal(pattern.length, state.lights)
        if (i === 0) {
          await choose((pattern[0] + 1) % 3, state)
          state = await read(2490)
          assert.equal(state.remaining, 2)
          assert.equal(state.phase, 'repeat')
        }
        for (const j of pattern) {
          await choose(j, state)
          state = await read(139)
        }
        assert.equal(state.phase, 'move')
        state = await read(2960)
      }
    }
    if (id === 'shabari') {
      if (touch) await drag('Start', 0.5)
      else await key.press('Space')
      for (let i = 0; i < 12 && !state.done; i++) {
        const s = state.fruit
        assert.equal(s.phase, 'hanging')
        const x = s.red ? s.dropX : s.dropX > 0.1 ? -0.91 : 0.95
        if (touch) {
          await drag('Move', s.red ? s.screen.x : s.dropX > 0.1 ? 0.25 : 0.75)
        } else {
          const delta = x - state.basket.x
          const side = delta > 0 ? 'ArrowRight' : 'ArrowLeft'
          await key.down(side)
          await read(Math.round((Math.abs(delta) / 4.37) * 1000))
          await key.up(side)
        }
        state = await read(113)
        if (i === 4) await shot('fruit')
        for (let k = 0; k < 18 && !state.done && state.spot === i; k++) state = await read(143)
        assert.equal(state.lives, 3)
      }
      if (touch) await drag('End', 0.5)
      assert.equal(state.collected, state.goal)
    }
    if (id === 'bharata' || id === 'trail') {
      await tap(state.targets.find((p) => p.mark === 'hooves'))
      state = await read(1180)
      assert.equal(state.remaining, 2)
      for (let i = 0; i < state.count; i++) {
        await choose(
          state.targets.findIndex((p) => p.mark !== 'hooves'),
          state,
        )
        state = await read(960)
        assert(state.walking)
        if (i === 1) await shot('fork')
        state = await read(994)
        assert.equal(state.index, i + 1)
      }
    }
    if (id === 'panchavati') {
      await tap(state.targets[1])
      state = await read(1220)
      assert.equal(state.current, 0)
      if (touch) {
        const start = state.targets[0]
        await drag('Start', start.x, start.y)
        await drag('Move', 0.52, 0.45)
        await key.press('p')
        await drag('End', 0.5)
        assert.equal((await read()).shell, 'pause')
        await key.press('p')
        state = await read(1160)
        assert.equal(state.current, 0)
        assert.equal(state.drag, undefined)
      }
      for (let i = 0; i < state.count; i++) {
        const j = state.targets.findIndex((p) => state.hud.detail.startsWith(p.material))
        assert(j >= 0)
        if (touch && i % 2 === 0) {
          const start = state.targets[j]
          const joint = state.joint
          assert(joint.x > 0.035 && joint.x < 0.965 && joint.y > 0.132 && joint.y < 0.88)
          await drag('Start', start.x, start.y)
          await drag('Move', joint.x, joint.y)
          await read(170)
          if (i === 2) await shot('drag')
          await drag('End', joint.x, joint.y)
        } else await choose(j, state)
        state = await read(818)
        assert.equal(state.current, i + 1)
        if (i === 2) await shot('frame')
      }
    }
    if (id === 'pampa' || id === 'chitrakuta') {
      const wrong = state.targets.findIndex((p) => !p.safe)
      await choose(wrong, state)
      state = await read(700)
      assert.equal(state.remaining, 2)
      for (let i = 0; i < state.count; i++) {
        for (let j = 0; j < 28 && !state.targets.some((p) => p.safe); j++) state = await read(88)
        assert.equal(state.row, i)
        await choose(
          state.targets.findIndex((p) => p.safe),
          state,
        )
        state = await read(360)
        assert(state.inAir)
        assert(state.lift > 0.63 && state.lift < 1.09)
        if (i === 2) await shot('jump')
        state = await read(i === state.count - 1 ? 1650 : 658)
      }
      assert.equal(state.remaining, 2)
      assert.equal(state.row, state.count + 1)
    }
    await shot('finish')
    const finish = state
    state = await read(2200)
    writeFileSync(
      path + '/' + id + '-' + width + '.json',
      JSON.stringify({ initial, finish, dialog: state.dialog }, null, 2),
    )
    assert.equal(state.shell, 'won')
    assert.equal(state.hud.progress, 1)
    assert.equal(state.episode.completed, 1)
    if (!touch && id === 'nikumbhila') {
      await key.press('r')
      await ready()
      await key.down('ArrowUp')
      await read(121)
      await key.press('p')
      await key.up('ArrowUp')
      const saved = await read(44500)
      assert.equal(saved.shell, 'pause')
      assert(saved.secondsLeft > 19.8)
      await key.press('p')
      state = await read(23300)
      assert.equal(state.shell, 'lost')
      assert.equal(state.secondsLeft, 0)
    }
    if (!touch && ['deer', 'sampati', 'horse'].includes(id)) {
      await key.press('r')
      await ready()
      assert.equal((await read()).elapsed, 0)
      await key.down('ArrowUp')
      state = await read(25000)
      await key.up('ArrowUp')
      assert.equal(state.shell, 'lost')
      if (id === 'deer') assert(state.stag.gap > 11)
      else assert.equal(state.health, 0)
    }
    assert.deepEqual(errors, [])
    console.log('PASS', id, width)
  } catch (e) {
    console.error(id, width, await read().catch(() => null))
    await shot('error')
    throw e
  } finally {
    await page.close()
  }
}

try {
  for (const touch of process.env.TOUCH === '1' ? [true] : process.env.TOUCH === '0' ? [false] : [false, true]) {
    for (const id of ids) await play(id, touch)
  }
} finally {
  await browser.close()
}

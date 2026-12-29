import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const root = process.env.BASE || pathToFileURL('dist/index.html').href
const profiles = ['keyboard', 'touch'].filter((x) => !process.env.PROFILE || process.env.PROFILE === x)
const ids =
  process.argv.length > 2
    ? process.argv.slice(2)
    : ['jatayu', 'jewels', 'surasa', 'simhika', 'burn', 'return', 'vibhishana', 'garuda', 'mountain', 'pushpaka']
const output = 'output/epic/flight/verification'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME || 'chrome',
  headless: true,
  args: ['--enable-gpu', '--disable-background-networking'],
})

async function play(profile) {
  const touch = profile === 'touch'
  const width = touch ? 390 : 1080
  const height = touch ? 844 : 675
  const page = await browser.newPage({
    hasTouch: touch,
    isMobile: touch,
    viewport: { width, height },
    offline: root.startsWith('file:'),
  })
  const errors = []
  await page.routeWebSocket(/.*/, () => {})
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 390))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  const finger = (type, x = 0.5, y = 0.61) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: x * width, y: y * height, id: 1 }],
    })
  const hold = async (down) =>
    touch ? finger(down ? 'touchStart' : 'touchEnd') : down ? page.keyboard.down('Space') : page.keyboard.up('Space')
  const tap = ({ x, y }) => page.touchscreen.tap(x * width, y * height)
  const drag = async (from, to) => {
    await finger('touchStart', from.x, from.y)
    await finger('touchMove', to.x, to.y)
    await finger('touchEnd')
  }
  const state = (ms = 0) =>
    page.evaluate((ms) => {
      if (ms) window.advanceTime(ms)
      return JSON.parse(window.render_game_to_text())
    }, ms)
  const ready = (id) =>
    page.waitForFunction(
      (id) => {
        const s = window.render_game_to_text && JSON.parse(window.render_game_to_text())
        return s && s.game === id && s.encounter === id && s.shell === 'play' && !s.started
      },
      id,
      { timeout: 45000 },
    )
  const shot = (name) => page.screenshot({ path: output + '/' + profile + '-' + name + '.jpg', quality: 87 })
  const keyMove = async (dx, dz, speed) => {
    const pressed = [
      [dx < 0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(dx)],
      [dz < 0 ? 'ArrowUp' : 'ArrowDown', Math.abs(dz)],
    ]
      .filter(([, distance]) => distance > 0.037)
      .sort((a, b) => a[1] - b[1])
    for (const [key] of pressed) await page.keyboard.down(key)
    let prior = 0
    for (const [key, distance] of pressed) {
      await state((1000 * (distance - prior)) / speed)
      prior = distance
      await page.keyboard.up(key)
    }
  }
  for (const id of ids) {
    const url = root + '?test#epic/' + id
    console.log(profile, id)
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await ready(id)
    await page.evaluate(() => document.fonts.ready)
    const before = await state()
    let s = await state(2600)
    assert.equal(s.started, false)
    assert.equal(s.elapsed, 0)
    assert.equal(before.score, s.score)
    await shot(id + '-open')
    await page.keyboard.press('p')
    assert.equal((await state(742)).shell, 'pause')
    await page.keyboard.press('p')
    assert.equal((await state()).started, false)
    const trace = [s]
    try {
      if (!touch && !process.env.FAST) {
        if (id === 'jewels') {
          for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 25 && (!s.readyToDrop || s.onTarget); j++) s = await state(220)
            assert(!s.onTarget)
            await page.keyboard.press('Space')
            await page.keyboard.press('Space')
            s = await state(1900)
            assert.equal(s.tries, i + 1)
          }
        } else if (id === 'surasa') {
          await hold(true)
          await state(300)
          await page.keyboard.press('p')
          await hold(false)
          await page.keyboard.press('p')
          assert.equal((await state()).mistakes, 0)
          for (let i = 0; i < 3; i++) await page.keyboard.press('Space')
        } else if (id === 'burn') {
          await page.mouse.click(width * 0.5, height * 0.48)
        } else if (id === 'garuda') {
          const f = s.heads[0]
          await page.mouse.move(f.x * width, f.y * height)
          await page.mouse.down()
          await page.mouse.move((f.x + 0.15) * width, f.y * height)
          assert.equal((await state(350)).heads[0].pulled, 0)
          await page.mouse.up()
        } else if (id === 'jatayu') {
          await page.mouse.click(12, height * 0.45)
          assert.equal((await state(380)).score, 0)
        } else await page.keyboard.press('Space')
        s = await state(55000)
        assert.equal(s.shell, 'lost', JSON.stringify(s))
        trace.push(s)
        await page.locator('#primary').click()
        await ready(id)
        s = await state(400)
      }
      switch (id) {
        case 'jatayu':
          if (!touch) {
            await page.keyboard.press('ArrowRight')
            s = await state()
            assert.equal(s.selected, 1)
          }
          for (let i = 0; i < 4; i++) {
            if (touch) await tap(s.fittings[s.selected])
            else await page.keyboard.press('Space')
            s = await state(243)
            assert.equal(s.score, i)
            s = await state(310)
            assert.equal(s.score, i + 1)
            assert(s.contactGap <= 0.116)
            if (i === 0) await shot(id + '-hit')
            trace.push(s)
            s = await state(530)
          }
          break
        case 'garuda':
          if (!touch) {
            await page.keyboard.press('ArrowLeft')
            s = await state()
            assert.equal(s.selected, 3)
          }
          for (let i = 0; i < 4; i++) {
            if (touch) {
              const h = s.heads[s.selected]
              await drag(h, { x: h.x + h.outward * 0.168, y: h.y })
            } else {
              await hold(true)
              s = await state(470)
              assert(s.heads[s.selected].pulled > 0 && s.score === i)
              await state(350)
              await hold(false)
            }
            s = await state(333)
            assert.equal(s.score, i + 1)
            if (i === 0) await shot(id + '-pull')
            trace.push(s)
          }
          break
        case 'surasa':
          for (let i = 0; i < 3; i++) {
            await hold(true)
            s = await state((s.releaseWindow.open + 0.198) * 1000)
            assert(s.green)
            if (i === 1) await shot(id + '-grow')
            await hold(false)
            s = await state(460)
            trace.push(s)
            assert.equal(s.score, i + 1)
          }
          await shot(id + '-shrink')
          break
        case 'simhika':
        case 'burn': {
          const fire = id === 'burn'
          const markers = fire ? s.roofs : s.links
          for (let i = 0; i < markers.length; i++) {
            const m = markers[i]
            const pilot = fire ? s.flame : s.hero
            if (touch) {
              if (fire) await tap(m.screen)
              else await drag(pilot.screen, m.screen)
            } else await keyMove(m.x - pilot.aimX, m.z - pilot.aimZ, fire ? 7.21 : 6.3)
            s = await state(touch ? 1333 : 750)
            assert.equal(s.score, i + 1, JSON.stringify(s))
            if (i === 2) await shot(id + '-action')
            trace.push(s)
          }
          break
        }
        case 'return':
        case 'pushpaka': {
          const lamps = id === 'pushpaka'
          for (let i = 0; i < 8; i++) {
            const x = lamps ? s.next.x : (s.next.left + s.next.right) / 2
            const distance = s.next.distance
            const duration = lamps ? 13.7 : 18.81
            const speed = lamps ? 8.32 : 10.98
            const dx = x - s.hero.aimX
            if (touch) await drag({ x: 0.5, y: 0.666 }, { x: 0.5 + x / (2.57 * s.hero.range), y: 0.66 })
            else await keyMove(dx, 0, speed)
            const dt = distance / duration - (touch ? 0 : Math.abs(dx) / speed) + (i === 0 ? 0.69 : 0.122)
            s = await state(1000 * dt)
            if (i === 2) await shot(id + '-action')
            if (lamps) assert.equal(s.score, i + 1, JSON.stringify(s))
            else {
              assert.equal(s.lives, 3, JSON.stringify(s))
              assert.equal(s.passed, i + 1)
            }
            trace.push(s)
          }
          s = await state(2990)
          if (!lamps) {
            assert.equal(s.greeting, true)
            assert.equal(s.hud.goal, '')
            await shot('return-shore')
            s = await state(1420)
            await shot('return-greeting')
          }
          break
        }
        case 'jewels': {
          for (let i = 0; i < 54 && !s.onTarget; i++) s = await state(175)
          assert(s.onTarget)
          if (touch) await tap({ x: 0.5, y: 0.627 })
          else await page.keyboard.press('Space')
          s = await state(571)
          assert(s.falling)
          trace.push(s)
          await shot(id + '-fall')
          s = await state(783)
          assert(s.landed)
          assert.equal(s.tries, 1)
          await shot(id + '-land')
          break
        }
        case 'vibhishana': {
          let active = false
          for (let i = 0; i < 7; i++) {
            const close = s.next.close
            if (active !== close) {
              await hold(close)
              active = close
            }
            s = await state(1000 * ((s.next.distance + 8.472) / 13.79 + (i === 0 ? 0.5 : 0)))
            assert.equal(s.score, i + 1)
            assert.equal(s.lives, 3, JSON.stringify(s))
            trace.push(s)
            if (i < 2) await shot(id + (close ? '-tight' : '-spread'))
          }
          if (active) await hold(false)
          await state(3630)
          break
        }
        case 'mountain': {
          let held = false
          let captured = false
          for (let i = 0; i < 130 && s.shell === 'play'; i++) {
            const aim = (s.ahead.lower + s.ahead.upper) / 2 + 0.567
            const rise = !s.started || s.height + 0.566 * s.vy < aim
            if (held !== rise) {
              await hold(rise)
              held = rise
            }
            s = await state(278)
            if (s.distance > 21 && !captured) {
              await shot(id + '-pass')
              captured = true
            }
            if (i % 5 === 0) trace.push(s)
            if (s.mode === 'victory') break
          }
          if (held) await hold(false)
          assert.equal(s.lives, 3, JSON.stringify(s))
          break
        }
        default:
          throw new Error('No flight test for ' + id)
      }
      s = await state(3280)
      assert.equal(s.shell, 'won', JSON.stringify(s))
      if (id === 'return') assert.equal(s.offerGap, 0)
      assert.deepEqual(errors, [])
      console.log('  won', s.elapsed, 's')
      await shot(id + '-won')
    } finally {
      trace.push(await state())
      writeFileSync(output + '/' + profile + '-' + id + '.json', JSON.stringify({ errors, trace }, null, 2))
    }
  }
  await page.close()
}
try {
  for (const profile of profiles) await play(profile)
} finally {
  await browser.close()
}

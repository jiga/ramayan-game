import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { courtHelp } from '../src/epic/court/levels.ts'
import { byLevel } from '../src/epic/books.ts'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = 'output/epic/checks/court'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
const tests = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(courtHelp)
const errors = [],
  failed = []
try {
  for (const touch of process.env.TOUCH === '1' ? [true] : process.env.TOUCH === '0' ? [false] : [false, true]) {
    const w = touch ? 390 : 1100,
      h = touch ? 844 : 676
    const p = await browser.newPage({
      viewport: { width: w, height: h },
      hasTouch: touch,
      isMobile: touch,
      offline: base.startsWith('file:'),
    })
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 350)))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 490))
    })
    await p.routeWebSocket(/.*/, () => {})
    p.setDefaultTimeout(60000)
    const state = (ms = 0) =>
      p.evaluate((ms) => {
        if (ms) advanceTime(ms)
        return JSON.parse(render_game_to_text())
      }, ms)
    const key = (c) => p.keyboard.press(c)
    const tap = ({ x, y }) => p.touchscreen.tap(x * w, y * h)
    const frame = async (id) =>
      p.screenshot({ type: 'jpeg', path: out + '/' + id + '-' + w + '.jpg', quality: 88, scale: 'css' })
    const swipe = async (dx, dy) => {
      const c = await p.context().newCDPSession(p)
      const t = (type, r) =>
        c.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: r == null ? [] : [{ x: w * 0.5 + dx * r, y: h * 0.5 + dy * r }],
        })
      await t('touchStart', 0)
      await t('touchMove', 1)
      await t('touchEnd')
      await c.detach()
    }
    let s
    const wait = async (ms) => (s = await state(ms))
    async function select(index) {
      if (touch) await tap(s.tiles[index])
      else {
        for (let k = 0; s.focus !== index && k <= s.tiles.length; k++) {
          await key('ArrowRight')
          await wait(0)
        }
        assert.equal(s.focus, index)
        await key('Space')
      }
      await wait(16)
    }
    const press = async (pt = { x: 0.51, y: 0.48 }) => (touch ? tap(pt) : key('Space'))
    const held = async (ms, pt = { x: 0.5, y: 0.49 }) => {
      if (touch) {
        const c = await p.context().newCDPSession(p)
        await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x * w, y: pt.y * h }] })
        await wait(ms)
        await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await c.detach()
      } else {
        await p.keyboard.down('Space')
        await wait(ms)
        await p.keyboard.up('Space')
      }
      await wait(30)
    }
    for (const [idx, id] of tests.entries()) {
      try {
        await p.goto(base + '?test#epic/' + id)
        await p.waitForFunction((id) => {
          if (!window.render_game_to_text) return false
          const s = JSON.parse(render_game_to_text())
          return s.game === id || s.mode === 'lost'
        }, id)
        assert.equal((await state()).game, id, errors.at(-1))
        if (idx === 0) await key('m')
        await wait(1780)
        assert.equal(s.episode.level, byLevel.get(id).number)
        assert(!s.started)
        await frame(id)
        if (idx === 0) {
          await key('p')
          await wait(2200)
          assert.equal(s.shell, 'pause')
          await p.click('#primary')
          await wait(0)
          assert(!s.started)
        }
        if (s.modeName === 'wedding') {
          for (let k = 0; k < 12; k++) {
            const choice = s.blooms.find((t) => t.color === s.next)
            if (touch) await tap(choice)
            else await key('Digit' + (1 + choice.i))
            await wait(321)
            assert.equal(s.strung, k + 1)
          }
          await wait(952)
          await frame('garlands')
        } else if (s.modeName === 'mithila') {
          for (let i = 0; i < 3; i++) {
            await held([617, 813, 954][i])
            await wait(391)
            assert.equal(s.round, i + 1)
          }
          assert(s.broken)
          assert.equal(s.pieces.length, 2)
          assert(s.pieces.every((part) => part.clearance > 0))
          await frame('broken')
        } else if (s.modeName === 'slide') {
          const plan = { sandals: 'URUL', kingship: 'LURDUL', token: 'RULUDLUR', crown: 'LULRDLURDU' }[id]
          for (const move of plan) {
            const d = 'LRUD'.indexOf(move)
            if (touch)
              await swipe(
                ...[
                  [-78, 0],
                  [78, 0],
                  [0, -81],
                  [0, 81],
                ][d],
              )
            else await key(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'][d])
            await wait(778)
          }
          assert.equal(s.moves, plan.length)
          assert.equal(s.cell, s.home)
        } else if (s.modeName === 'lamps') {
          for (let k = 0; k < 180 && !s.finished; k++) {
            if (s.launch && s.target >= 0 && !s.lamps[s.target].on) {
              await press()
              await wait(521)
            } else await wait(184)
          }
        } else if (s.modeName === 'dial') {
          for (let i = s.bands.length - 1; i >= 0; i--) {
            if (!touch && s.focus !== i) {
              await key('ArrowDown')
              await wait(0)
            }
            for (let k = 0; k < s.stops && s.bands[i].offset !== 0; k++) {
              if (touch) await tap(s.bands[i])
              else await key(s.bands[i].offset > s.stops * 0.5 ? 'ArrowRight' : 'ArrowLeft')
              await wait(125)
            }
            assert.equal(s.bands[i].offset, 0)
          }
          await wait(600)
        } else if (s.modeName === 'memory') {
          const faces = [...new Set(s.tiles.map((v) => v.face))]
          const pairs = faces.map((f) => s.tiles.filter((v) => v.face === f).map((t) => t.i))
          await press()
          await wait(530)
          assert(s.tiles.every((v) => v.face === null))
          for (const pair of s.goal === 1 ? [pairs[faces.indexOf('anklet')]] : pairs) {
            await select(pair[0])
            await wait(258)
            await select(pair[1])
            await wait(691)
          }
        } else if (s.modeName === 'signals') {
          if (id === 'recital') {
            for (const item of ['bow', 'sandals', 'anklet', 'jewel', 'arrows', 'crown']) {
              await select(s.tiles.find((t) => t.face === item).i)
              await wait(228)
            }
          } else {
            await press()
            await wait(40)
            for (let r = 0; r < 5 && !s.finished; r++) {
              const seen = []
              for (let k = 0; k < 39 && s.waiting; k++) {
                await wait(168)
                if (s.active >= 0 && !seen.at(s.pulse) && seen[s.pulse] === undefined) seen[s.pulse] = s.active
              }
              assert.equal(seen.length, s.goal)
              for (const t of seen) {
                await select(t)
                await wait(137)
              }
            }
          }
        } else {
          throw Error('Missing control driver for ' + s.modeName)
        }
        if (s.finale) {
          await wait(2450)
          await frame(id === 'crown' ? 'crowning' : id + '-scene')
        }
        await wait(2550)
        assert.equal(s.shell, 'won', id + ' ' + JSON.stringify(s).slice(0, 640))
        if (id === 'shiva') {
          console.log('Broken bow', s.pieces)
          assert(s.pieces.every((part) => part.hit && part.clearance >= 0 && part.clearance < 0.004))
        }
        await frame(id + '-won')
        console.log('PASS', id, w, s.episode.level, s.episode.completed)
      } catch (e) {
        failed.push([id, w, String(e).slice(0, 410)])
        console.log('FAIL', failed.at(-1))
        await frame(id + '-failed')
      }
    }
    await p.close()
  }
  assert.deepEqual(failed, [])
  assert.deepEqual(errors, [])
} finally {
  console.log('Errors', errors.slice(0, 6))
  await browser.close()
}

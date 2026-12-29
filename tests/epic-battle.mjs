// Play the campaign with normal canvas inputs. Only the fixed-step clock comes from test mode.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const folder = 'output/epic/battle/play'
mkdirSync(folder, { recursive: true })
const url = (process.env.BASE || pathToFileURL('dist/index.html').href) + '?test#epic/'
const levels = process.argv.slice(2)
if (!levels.length)
  levels.push(
    'sala',
    'tataka',
    'yajna',
    'parashurama',
    'viradha',
    'khara',
    'kabandha',
    'vali',
    'grove',
    'angada',
    'samudra',
    'kumbhakarna',
    'indrajit',
    'ravana',
    'lavana',
  )
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })

async function play(touch) {
  const width = touch ? 390 : 1100,
    height = touch ? 844 : 650
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    offline: url.startsWith('file:'),
  })
  await page.routeWebSocket(/.*/, () => {})
  const session = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 800))
  })
  const read = (ms = 0) =>
    page.evaluate((ms) => {
      if (ms) window.advanceTime(ms)
      return JSON.parse(window.render_game_to_text())
    }, ms)
  const down = async ({ x, y }) => {
    assert.ok(x > 0.02 && x < 0.98 && y > 0.09 && y < 0.91, JSON.stringify({ x, y }))
    if (touch)
      return session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: x * width, y: y * height }],
      })
    await page.mouse.move(x * width, y * height)
    await page.mouse.down()
  }
  const up = () =>
    touch ? session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up()
  for (const id of levels) {
    const label = id + '-' + width
    const trace = []
    const capture = (name) => page.screenshot({ path: folder + '/' + label + '-' + name + '.jpg', quality: 89 })
    const ready = () =>
      page.waitForFunction(
        (id) => {
          if (!window.render_game_to_text) return false
          const s = JSON.parse(window.render_game_to_text())
          return s.shell === 'play' && s.battle === id
        },
        id,
        { timeout: 90000, polling: 100 },
      )
    try {
      if (page.url() === 'about:blank') await page.goto(url + id)
      else
        await page.evaluate((id) => {
          location.hash = 'epic/' + id
        }, id)
      await ready()
      let state = await read(710)
      assert.equal(state.time, 0)
      assert.equal(state.started, false)
      if (!['grove', 'angada', 'kabandha'].includes(id)) assert.equal(state.shots, 0)
      await capture('ready')
      if (id === 'angada' || id === 'grove') {
        for (let i = 0; i < 7 && !state.result; i++) {
          const target = state.targets[0]
          await down(target)
          state = await read(id === 'angada' && target.label === 'Guard' ? 1000 * target.secondsLeft + 35 : 870)
          assert.ok(state.held)
          if (i < 2 || target.label !== 'Guard') await capture(state.phase + '-' + i)
          await up()
          if (id === 'grove') {
            state = await read(630)
            await capture('strike-' + i)
            state = await read(960)
            assert.ok(state.handDistance <= 0.653, 'Hanuman must reach ' + target.label + ' with his palm')
          } else state = await read(220)
          trace.push({
            target: target.label,
            phase: state.phase,
            time: state.time,
            score: state.score,
            lives: state.lives,
            distance: state.handDistance,
          })
          assert.equal(state.lives, 3)
        }
        state = await read(1700)
        assert.equal(state.shell, 'won')
        assert.equal(state.score, id === 'grove' ? 3 : 4)
        assert.deepEqual(errors, [])
        await capture('result')
        writeFileSync(folder + '/' + label + '.json', JSON.stringify({ id, touch, trace, state }, null, 2))
        console.log(label, state.shell, JSON.stringify(trace))
        continue
      }
      if (id === 'kabandha') {
        for (const target of state.targets) {
          await down(target)
          state = await read(1030)
          assert.equal(state.selected, target.label)
          const blade = state.targets.find((t) => t.label === target.label)
          assert.ok(blade.gold)
          await capture(target.label)
          await up()
          state = await read(350)
          trace.push({ name: target.label, reach: blade.reach, cuts: state.score })
        }
        state = await read(1700)
        assert.equal(state.shell, 'won')
        assert.equal(state.score, 2)
        assert.ok(state.contacts.every((distance) => distance <= 0.304))
        assert.deepEqual(errors, [])
        await capture('result')
        writeFileSync(folder + '/' + label + '.json', JSON.stringify({ id, touch, trace, state }, null, 2))
        console.log(label, state.shell, state.score, 'cuts', JSON.stringify(trace))
        continue
      }
      if (id === 'sala') {
        await page.keyboard.press('p')
        assert.equal((await read(1800)).shell, 'pause')
        await page.keyboard.press('p')
        assert.equal((await read()).time, 0)
        await down(state.targets[0])
        await up()
        state = await read(930)
        assert.equal(state.score, 1)
        assert.equal(state.shots, 1)
        assert.ok(state.ready)
      }
      if (id === 'vali' || id === 'parashurama') {
        const innocent = state.targets.find((t) => t.label === (id === 'vali' ? 'Sugriva' : 'Parashurama'))
        await down(innocent)
        await read(220)
        await up()
        state = await read(1950)
        assert.equal(state.shell, 'lost', 'The protected person must be safe')
        await page.keyboard.press('r')
        await ready()
        state = await read(350)
        assert.equal(state.shots, 0)
      }
      const phases = new Set()
      for (let i = 0; i < 18 && !state.result; i++) {
        for (let j = 0; !state.result && (!state.targets.length || !state.ready) && j < 40; j++) state = await read(150)
        if (state.result) break
        const choices = state.targets.filter((t) => !['Illusion', 'Sugriva', 'Parashurama'].includes(t.label))
        const target = choices.sort((a, b) => a.secondsLeft - b.secondsLeft)[0]
        assert.ok(target, id + ' has no active target')
        const full =
          ['Khara', 'Ravana', 'Breastplate', 'Ruby', 'Sal 1', 'Lavana'].includes(target.label) || id === 'khara'
        await down(target)
        const hold = await read(full ? 820 : 280)
        assert.equal(hold.held, true)
        assert.equal(hold.lock, target.id, 'The draw should follow ' + target.label)
        assert.equal(hold.charge > 0.985, full)
        assert.ok(Math.hypot(...hold.bow.nock.map((n, k) => n - hold.bow.tail[k])) < 0.0001)
        if (!phases.has(state.phase)) {
          await capture(state.phase)
          phases.add(state.phase)
        }
        await up()
        const launch = await read(35)
        assert.ok(launch.releasing || launch.shots === state.shots + 1)
        if (id === 'sala') {
          state = await read(900)
          assert.ok(state.score >= 2 && state.score <= 5)
          assert.equal(state.arrows[0].hits, state.score)
          await capture('flight')
          state = await read(1050)
          assert.equal(state.score, 7)
          assert.equal(state.lastContact.arrow, 2)
        } else state = await read(705)
        trace.push({
          label: target.label,
          phase: hold.phase,
          shot: state.shots,
          charge: hold.charge,
          time: state.time,
          hit: state.lastContact,
          score: state.score,
          lives: state.lives,
        })
      }
      state = await read(2500)
      await capture('result')
      assert.equal(state.shell, 'won', JSON.stringify({ id, state: state.result, trace }))
      assert.equal(state.lives, 3, 'A correct run must preserve all shields')
      assert.deepEqual(errors, [])
      writeFileSync(
        folder + '/' + label + '.json',
        JSON.stringify({ id, touch, phases: [...phases], trace, state }, null, 2),
      )
      console.log(label, state.shell, state.shots, 'arrows', phases.size, 'phases', state.time.toFixed(2), 's')
    } catch (error) {
      console.error(errors)
      await capture('failure')
      writeFileSync(
        folder + '/' + label + '-failure.json',
        JSON.stringify({ trace, state: await read(), errors }, null, 2),
      )
      throw error
    }
  }
  await page.close()
}

try {
  if (process.env.INPUT !== 'touch') await play(false)
  if (process.env.INPUT !== 'mouse') await play(true)
} finally {
  await browser.close()
}

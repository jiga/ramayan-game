// Exercise real loss of the graphics context, a stalled download and background input.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const { BASE = 'http://127.0.0.1:5363/', SAVE = 'output/pace/recovery', BASELINE } = process.env
mkdirSync(SAVE, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const page = await browser.newPage({
  viewport: { width: 824, height: 540 },
  hasTouch: true,
  offline: BASE.startsWith('file:'),
})
const issues = [],
  events = []
page.setDefaultTimeout(65000)
page.on('pageerror', (e) => issues.push(e.message.slice(0, 230)))
page.on('console', (m) => {
  if (m.type() === 'error') issues.push(m.text().slice(0, 180))
})
await page.routeWebSocket(/.*/, () => {})
await page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype
  window.draws = 0
  for (const method of ['drawArrays', 'drawElements', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = gl[method]
    gl[method] = function (...args) {
      window.draws++
      return draw.apply(this, args)
    }
  }
  addEventListener('webglcontextlost', () => (window.lost = true), true)
  addEventListener('webglcontextrestored', () => (window.restored = true), true)
})
const read = () => page.evaluate(() => JSON.parse(render_game_to_text()))
const wait = (mode) =>
  page.waitForFunction((mode) => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === mode, mode)
const log = async (label) => {
  const { mode, time, elapsed, shots, player, game, shell, turns } = await read()
  const info = {
    label,
    mode,
    game,
    shell,
    time,
    elapsed,
    shots,
    position: player?.position,
    action: player?.action,
    turns,
    draws: await page.evaluate(() => window.draws),
  }
  console.log(info)
  events.push(info)
  return info
}
const delay = (ms) => page.waitForTimeout(ms)
const key = (k) => page.keyboard.press(k)
const pauseCheck = async (mode) => {
  await wait(mode)
  await delay(280)
  const a = await log('freeze ' + mode)
  await delay(520)
  const b = await log('still ' + mode)
  assert.equal(a.time, b.time)
  if (!BASELINE) assert.equal(a.draws, b.draws, mode + ' should not render unchanged')
}
const lose = async () => {
  await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    window.restored = window.lost = false
    window.fault = gl.getExtension('WEBGL_lose_context')
    if (!window.fault) throw Error('No loss extension')
    window.fault.loseContext()
  })
  await page.waitForFunction(() => window.lost)
  await delay(350)
}
const restore = async () => {
  await page.evaluate(() => window.fault.restoreContext())
  await page.waitForFunction(() => window.restored)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await delay(380)
}
try {
  await page.goto(BASE + '#rpg')
  await wait('play')
  await page.keyboard.down('w')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.position[2] < -1)
  await page.keyboard.up('w')
  await page.keyboard.down('b')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.draw === 1)
  await page.evaluate(() => dispatchEvent(new Event('blur')))
  await page.keyboard.up('b')
  await pauseCheck('pause')
  await key('p')
  await wait('play')
  await delay(540)
  assert.equal((await read()).arrows?.length ?? 0, 0)
  await key('z')
  await pauseCheck('photo')
  const shot = page.waitForEvent('download', { timeout: 10000 }).catch(() => null)
  await page.locator('[data-photo=save]').click()
  const file = await shot
  if (!file && !BASELINE) throw Error('Missing photo')
  await key('z')
  await wait('play')
  await delay(420)
  const prior = await log('before loss')
  const save = await page.evaluate(() => localStorage.getItem('ramayan.pilgrimage.v1'))
  await lose()
  const stop = await log('GPU lost')
  await delay(410)
  const still = await log('lost idle')
  await restore()
  const back = await log('restored')
  await page.screenshot({ path: SAVE + '/recovered.jpg', quality: 90 })
  if (!BASELINE) {
    assert.equal(stop.time, still.time)
    assert.equal(back.mode, 'pause')
    assert.deepEqual(back.position, prior.position)
    assert.equal(save, await page.evaluate(() => localStorage.getItem('ramayan.pilgrimage.v1')))
    await key('p')
    await wait('play')
    await page.keyboard.down('w')
    await delay(440)
    await page.keyboard.up('w')
    const play = await log('walked again')
    assert(play.time > back.time && play.position[2] < back.position[2])
  }
  await page.evaluate(() => (location.hash = 'epic/setu'))
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'setu')
  await key('ArrowRight')
  await key('Space')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).turns === 1)
  if (!BASELINE) {
    // Lose the restored context while its first image is pending. Only the second restore can finish.
    await page.evaluate(() => {
      const gl = document.querySelector('#world').getContext('webgl2')
      const wait = gl.clientWaitSync
      window.resets = 0
      addEventListener('webglcontextrestored', () => window.resets++, true)
      gl.clientWaitSync = function (...args) {
        if (window.resets !== 1) return wait.apply(this, args)
        gl.clientWaitSync = wait
        const loss = this.getExtension('WEBGL_lose_context')
        addEventListener(
          'webglcontextlost',
          () => {
            dispatchEvent(new Event('resize'))
            setTimeout(() => loss.restoreContext(), 120)
          },
          { capture: true, once: true },
        )
        loss.loseContext()
        return this.TIMEOUT_EXPIRED
      }
    })
  }
  await lose()
  await restore()
  const setu = await log('bridge restored')
  if (!BASELINE) {
    assert.equal(await page.evaluate(() => window.resets), 2)
    assert.equal(setu.shell, 'pause')
    assert.equal(setu.turns, 1)
    await key('p')
    await wait('play')
    await page.setViewportSize({ width: 412, height: 854 })
    await page.waitForFunction(() => document.querySelector('#world').width === 412)
    await page.screenshot({ path: SAVE + '/bridge.jpg', quality: 90 })
  }
  if (!BASELINE) {
    for (const route of ['leap', 'bow', 'epic/surasa']) {
      await page.evaluate((route) => (location.hash = route), route)
      await page.waitForFunction((route) => JSON.parse(render_game_to_text()).game === route, route.split('/').at(-1))
      await key('Space')
      await page.waitForFunction(
        () => {
          const s = JSON.parse(render_game_to_text())
          return s.game === 'bow' ? s.shots > 0 && s.ready && s.view === 'bow' : s.elapsed > 0.25
        },
        undefined,
        { timeout: 10000 },
      )
      await lose()
      await restore()
      const current = await log('resumed ' + route)
      assert.equal(current.shell, 'pause')
      const paused = await read()
      await page.click('#primary')
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).shell === 'play')
      await key('Space')
      await page.waitForFunction(
        ({ shots, elapsed, time }) => {
          const s = JSON.parse(render_game_to_text())
          return s.game === 'bow' ? s.shots > shots && s.time > time + 0.15 : s.elapsed > elapsed + 0.25
        },
        paused,
        { timeout: 10000 },
      )
      const after = await log('redrew ' + route)
      assert(after.draws > current.draws)
      await page.screenshot({ path: SAVE + '/' + route.split('/').at(-1) + '.jpg', quality: 87 })
    }
  }
  if (!BASELINE) {
    // Reset the context after shader submission and before the browser reports completion.
    await page.addInitScript(() => {
      if (location.search !== '?during-compile') return
      const gl = WebGL2RenderingContext.prototype
      const query = gl.getProgramParameter
      const link = gl.linkProgram
      let once = false
      function reset(context) {
        once = true
        const loss = context.getExtension('WEBGL_lose_context')
        addEventListener('webglcontextlost', () => setTimeout(() => loss.restoreContext(), 80), {
          capture: true,
          once: true,
        })
        setTimeout(() => loss.loseContext(), 1)
      }
      gl.linkProgram = function (program) {
        const result = link.call(this, program)
        if (!once && !this.getExtension('KHR_parallel_shader_compile')) reset(this)
        return result
      }
      gl.getProgramParameter = function (program, id) {
        if (id !== 0x91b1) return query.call(this, program, id)
        if (!once) {
          reset(this)
          return false
        }
        return query.call(this, program, id)
      }
    })
    await page.goto(BASE + '?during-compile#epic/birth')
    await page.waitForFunction(
      () => window.restored && window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'birth',
    )
    await delay(360)
    assert.equal((await log('restored during compilation')).shell, 'play')
    // A graphics reset can also arrive after the first draw, before it reaches the screen.
    await page.addInitScript(() => {
      if (location.search !== '?during-first-draw') return
      const gl = WebGL2RenderingContext.prototype
      const wait = gl.clientWaitSync
      gl.clientWaitSync = function (...args) {
        gl.clientWaitSync = wait
        const loss = this.getExtension('WEBGL_lose_context')
        addEventListener('webglcontextlost', () => setTimeout(() => loss.restoreContext(), 80), {
          capture: true,
          once: true,
        })
        loss.loseContext()
        return this.TIMEOUT_EXPIRED
      }
    })
    await page.goto(BASE + '?during-first-draw#epic/garuda')
    await page.waitForFunction(
      () => window.restored && window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'garuda',
    )
    assert.equal((await log('restored during first picture')).shell, 'play')
  }
  if (!BASE.startsWith('file:')) {
    let release
    const gate = new Promise((resolve) => (release = resolve))
    const loading = page.waitForRequest((r) => /\/coast[^/]*\.(?:hdr|gzip)$/.test(r.url()))
    await page.route(
      /\/coast[^/]*\.(?:hdr|gzip)$/,
      async (route) => {
        await gate
        await route.continue()
      },
      { times: 1 },
    )
    await page.goto(BASE + '?retry#setu', { waitUntil: 'domcontentloaded' })
    await loading
    if (!BASELINE) {
      assert(await page.locator('#loading').isVisible())
      assert.equal(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 0)
    }
    await key('Escape')
    await delay(520)
    const result = await log('escape from load')
    release()
    if (!BASELINE) {
      assert.equal(result.mode, 'menu')
      await page.evaluate(() => {
        location.hash = 'bow'
      })
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).mode === 'loading')
      await page.evaluate(() => {
        location.hash = 'leap'
      })
      await page.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'leap')
      await delay(1060)
      assert.equal((await log('last route')).game, 'leap')
    }
  }
  console.log('errors', issues.slice(0, 4))
  if (!BASELINE) assert.deepEqual(issues, [])
} finally {
  writeFileSync(SAVE + '/result.json', JSON.stringify({ events, issues }, null, 2))
  await browser.close()
}

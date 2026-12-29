// A second tab, a cancelled arrow, a mouse and a touch journey. Never set the location to win a challenge.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/rpg/access'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'] })
const errors = [],
  records = []
function watch(p) {
  p.setDefaultTimeout(64000)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 451)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 456))
  })
  return p
}
const wait = (p, mode) =>
  p.waitForFunction((mode) => {
    if (!window.render_game_to_text) return false
    const s = JSON.parse(render_game_to_text())
    return s.mode === mode || s.game === mode
  }, mode)
const read = (p, ms = 0) =>
  p.evaluate((ms) => {
    if (ms) advanceTime(ms)
    return JSON.parse(render_game_to_text())
  }, ms)
async function take(p, name) {
  const s = await read(p)
  console.log(name, s.mode, s.player?.action, s.player?.position, s.save?.rank)
  await p.screenshot({ path: out + '/' + name + '.jpg', quality: 90 })
  records.push({ name, state: s })
  assert.deepEqual(errors, [])
  return s
}
const fresh = async (opts) => {
  const ctx = await b.newContext({ offline: base.startsWith('file:'), ...opts })
  await ctx.routeWebSocket(/.*/, () => {})
  return ctx
}
try {
  const ctx = await fresh({ viewport: { width: 1186, height: 732 } })
  const old = watch(await ctx.newPage())
  await old.goto(base + '?test')
  await wait(old, 'title')
  await read(old, 1344)
  await take(old, 'title')
  const p = watch(await ctx.newPage())
  await p.goto(base + '?test')
  await wait(p, 'title')
  const press = (key) => p.keyboard.press(key)
  const click = (id) => p.locator('[data-link="' + id + '"]').click()
  const focus = () => p.evaluate(() => document.activeElement.dataset.link)
  await press('Tab')
  assert.equal(await focus(), 'books')
  await press('Shift+Tab')
  assert.equal(await focus(), 'begin')
  await press('Enter')
  await wait(p, 'play')
  await read(p, 3153)
  await wait(old, 'newer')
  await take(old, 'changed')
  await old.close()
  await p.keyboard.down('w')
  await read(p, 462)
  await p.keyboard.down('Alt')
  await p.keyboard.up('w')
  await p.keyboard.up('Alt')
  let s = await read(p, 588)
  assert(Math.abs(s.player.velocity[2]) < 0.014)
  const before = s.player.position[2]
  assert.equal((await read(p, 640)).player.position[2], before)
  await p.keyboard.down('b')
  await read(p, 202)
  await press('p')
  await p.keyboard.up('b')
  s = await take(p, 'pause')
  assert.equal(s.mode, 'pause')
  await press('p')
  s = await read(p, 710)
  assert.equal(s.arrows.length, 0)
  assert.equal(s.player.action, 'move')
  await p.keyboard.down('a')
  await read(p, 250)
  await p.keyboard.up('a')
  s = await read(p, 379)
  assert.equal(s.available?.id, 'camp')
  await press('e')
  await read(p, 1100)
  await take(p, 'shrine')
  assert.equal(await focus(), 'recover')
  await press('Tab')
  assert.equal(await focus(), 'skills')
  await press('Enter')
  await wait(p, 'skills')
  await press('Escape')
  await wait(p, 'rest')
  await click('book')
  await wait(p, 'book')
  await click('memory/shiva')
  await wait(p, 'shiva')
  await read(p, 1740)
  assert.equal(new URL(p.url()).hash, '#memory/shiva')
  await p.reload()
  await wait(p, 'shiva')
  await press('p')
  assert.equal(await p.locator('#leave').textContent(), 'Return to journey')
  await p.click('#leave')
  await wait(p, 'rpg')
  await read(p, 766)
  s = await take(p, 'resume-memory')
  assert.equal(s.save.shrine, 'camp')
  await ctx.close()
  const small = await fresh({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  })
  const phone = watch(await small.newPage())
  const touch = await small.newCDPSession(phone)
  const finger = (type, points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const center = async (id) => {
    const r = await phone.locator(id).boundingBox()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 1 }
  }
  const action = (k) => '[data-button="' + k + '"]'
  const tap = (k) => phone.tap(action(k))
  await phone.goto(base + '?test')
  await wait(phone, 'title')
  const portrait = await read(phone, 1130)
  const lensHeight = portrait.camera.eye[1] - portrait.player.position[1]
  assert(lensHeight > 1.43 && lensHeight < 1.73, 'Frame Rama close to eye height on phones')
  await take(phone, 'portrait-title')
  await phone.tap('[data-link=begin]')
  const turning = await read(phone, 365)
  assert.equal(await phone.locator('.rpg-place').evaluate((node) => node.style.opacity), '0')
  await phone.evaluate(() => window.dispatchEvent(new Event('resize')))
  assert.deepEqual((await read(phone)).camera.eye, turning.camera.eye, 'Resize interrupted the opening turn')
  const approach = await read(phone, 1035)
  const follow = await read(phone, 25)
  const shift = follow.camera.eye.map((value, i) => value - approach.camera.eye[i])
  assert(Math.hypot(...shift) < 0.02, 'The opening turn must settle at the shoulder camera')
  await read(phone, 2675)
  await take(phone, 'portrait-walk')
  await tap('map')
  assert.equal((await read(phone)).mode, 'journal')
  await phone.tap('[data-link=book]')
  await take(phone, 'chapters')
  const point = await center('.story-scroll [data-link="memory/tataka"]')
  await finger('touchStart', [point])
  for (let i = 1; i <= 6; i++) await finger('touchMove', [{ ...point, y: point.y - 25 * i }])
  await finger('touchEnd', [])
  await phone.waitForFunction(() => document.querySelector('.story-scroll').scrollTop > 9)
  await phone.tap('[data-link=back]')
  await phone.tap('[data-link=resume]')
  const bow = await center(action('bow'))
  await finger('touchStart', [bow])
  s = await read(phone, 831)
  assert.equal(s.player.action, 'draw')
  await finger('touchCancel', [])
  s = await read(phone, 208)
  assert.equal(s.mode, 'pause')
  assert.equal(s.arrows.length, 0)
  await phone.tap('[data-link=resume]')
  const stick = await center('[data-stick]')
  await finger('touchStart', [stick])
  await finger('touchMove', [{ ...stick, y: stick.y - 50 }])
  await read(phone, 1220)
  await finger('touchStart', [
    { ...stick, y: stick.y - 50 },
    { ...bow, id: 2 },
  ])
  s = await read(phone, 917)
  assert(s.player.position[2] < -6)
  assert.equal(s.player.action, 'draw')
  await take(phone, 'two-fingers')
  await finger('touchEnd', [])
  s = await read(phone, 51)
  assert(
    s.arrows.some((a) => a.source === 'rama'),
    JSON.stringify(s.player),
  )
  await read(phone, 849)
  await tap('roll')
  s = await read(phone, 276)
  assert.equal(s.player.action, 'roll')
  await take(phone, 'dodge')
  await read(phone, 654)
  await tap('jump')
  s = await read(phone, 241)
  assert.equal(s.player.grounded, false)
  await read(phone, 830)
  await tap('cut')
  assert.equal((await read(phone, 286)).player.action, 'cut')
  await read(phone, 793)
  await tap('heavy')
  assert.equal((await read(phone, 375)).player.action, 'heavy')
  await read(phone, 1024)
  await tap('pause')
  await phone.setViewportSize({ width: 844, height: 390 })
  await take(phone, 'landscape-pause')
  await phone.tap('[data-link=resume]')
  await read(phone, 360)
  await take(phone, 'landscape-game')
  await small.close()
  console.log(
    'PASS title, keyboard-only, older tab protection, pause, challenge return, phone scroll, cancellation, two-finger aim, attacks, rotation',
  )
} finally {
  writeFileSync(out + '/record.json', JSON.stringify({ errors, records }, null, 2))
  await b.close()
}

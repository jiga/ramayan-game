// Check the real public address in a new profile. Play on the browser clock.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = new URL(process.env.BASE || 'https://ramayan-game.pages.dev/').origin
const out = process.env.SAVE || 'output/cloudflare/public'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = [],
  assets = new Set(),
  steps = []
page.setDefaultTimeout(110000)
page.on('console', (m) => {
  if (m.type() === 'error') {
    const failed = m.location().url.slice(0, 156) + ' ' + m.text().slice(0, 250)
    console.log(failed)
    errors.push(failed)
  }
})
page.on('pageerror', (e) => {
  console.log(e.message.slice(0, 250))
  errors.push(e.message.slice(0, 250))
})
page.on('response', (r) => {
  if (!r.url().startsWith(base)) return
  const file = new URL(r.url()).pathname
  if (r.status() >= 400) errors.push(r.status() + ' ' + file)
  if (file.startsWith('/assets/')) assets.add(file)
})
const read = () => page.evaluate(() => JSON.parse(render_game_to_text()))
const snap = async (name) => {
  await page.screenshot({ path: out + '/' + name + '.jpg', quality: 93 })
  steps.push({ name, url: page.url(), assets: assets.size })
  console.log(steps.at(-1))
}
try {
  const start = Date.now()
  const response = await page.goto(base + '/', { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === 'title')
  console.log('Title after', Date.now() - start, 'ms')
  await snap('title')
  await page.click('[data-link=begin]')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).mode === 'play')
  const initial = await read()
  assert.equal(initial.region, 'hermitage')
  await page.keyboard.down('w')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.position[2] < -4)
  await page.keyboard.up('w')
  await page.keyboard.down('b')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.draw === 1)
  await snap('draw')
  await page.keyboard.up('b')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).player.action === 'release')
  await page.keyboard.press('p')
  await page.click('[data-link=books]')
  await page.waitForSelector('#read')
  assert.equal((await read()).selected, 'birth')
  await snap('books')
  await page.goto(base + '/#epic/setu')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'setu')
  await page.waitForFunction(() => JSON.parse(render_game_to_text()).stones?.some((s) => s.i === 6 && s.mark === null))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await page.waitForFunction(
    () => JSON.parse(render_game_to_text()).stones.some((s) => s.i === 6 && s.mark === 'राम'),
    null,
    { timeout: 8000 },
  )
  assert.equal((await read()).turns, 1)
  await snap('inscription')
  await page.goto(base + '/3D-Guide.html')
  await page.waitForSelector('article')
  while (await page.locator('#more').isVisible()) await page.click('#more')
  assert.equal(await page.locator('article').count(), 472)
  await page.goto(base + '/Rama-study.html')
  await page.waitForSelector('#split')
  await page.evaluate(() => Promise.all(['original', 'game'].map((k) => document.getElementById(k).decode())))
  await snap('study')
  await page.setViewportSize({ width: 752, height: 992 })
  await page.goto(base + '/#rpg')
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'rpg')
  assert.equal((await read()).region, 'hermitage')
  await snap('portrait')
  assert.deepEqual(errors, [])
  console.log('PASS live movement, bow release, story mode, राम, 3D guide, comparison and portrait play')
} finally {
  writeFileSync(out + '/result.json', JSON.stringify({ base, errors, steps, assets: [...assets] }, null, 2))
  await browser.close()
}

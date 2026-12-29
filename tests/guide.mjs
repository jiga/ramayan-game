import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const p = await b.newPage({ viewport: { width: 1366, height: 830 }, offline: true })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 400))
})
const url = pathToFileURL('dist/3D-Guide.html').href
mkdirSync('output/third/guide', { recursive: true })
const shot = (name) => p.screenshot({ path: 'output/third/guide/' + name + '.jpg', type: 'jpeg', quality: 91 })
try {
  await p.goto(url)
  await p.waitForSelector('article')
  await p.evaluate(() => Promise.all(Array.from(document.images, (i) => i.decode())))
  await shot('start')
  const start = await p.locator('#count').innerText()
  while (await p.locator('#more').isVisible()) await p.click('#more')
  const total = await p.locator('article').count()
  const demos = await p.locator('.watch').count()
  console.log({ total, demos, start })
  assert.equal(total, 472)
  assert.equal(demos, 384)
  await p.click('#reset')
  await p.evaluate(() => scrollTo(0, 0))
  for (const label of ['depth', 'bloom', 'ao', 'normals', 'light']) {
    await p.selectOption('#display', label)
    await p.evaluate(() => document.querySelector('#pass').decode())
    assert((await p.locator('#pass').evaluate((img) => img.naturalWidth)) > 0)
  }
  for (const q of [
    'ccd',
    'foot planting',
    'PBR',
    'moment of inertia',
    'glTF',
    'depth buffer',
    'A*',
    'wake',
    'quaternion',
    'Lumen',
    'Anchor point',
    'Modal superposition',
    'Orbit camera',
    'XPBD',
    'light probe',
    'PCSS',
    'refraction',
  ]) {
    await p.fill('#search', q)
    const n = await p.locator('article').count()
    console.log(q, n, await p.locator('h3').first().textContent({ timeout: 2000 }))
    assert(n > 0)
  }
  await p.fill('#search', 'qzxqzznoresults')
  assert(await p.locator('#noResults').isVisible())
  await p.click('#reset')
  await p.selectOption('#scope', 'other')
  assert.equal(await p.locator('.watch').count(), 0)
  await p.selectOption('#scope', 'setu')
  assert((await p.locator('.watch').count()) > 0)
  await p.click('#reset')
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 })
    await p.evaluate(() => scrollTo(0, 0))
    await shot(String(width))
    const excess = await p.evaluate(() => document.body.scrollWidth - innerWidth)
    assert(excess <= 0, width + 'px overflow ' + excess)
  }
  for (const [term, chapter] of [
    ['Frame-rate independence', 'setu'],
    ['Input cancellation', 'bow'],
    ['Pointer capture', 'bow'],
    ['Pause', 'bow'],
    ['Regression test', 'bow'],
    ['Split-finger hook', 'bow'],
    ['Over-the-shoulder camera', 'bow'],
    ['Global illumination (GI)', 'bow'],
    ['Caustics', 'setu'],
    ['Irradiance', 'leap'],
  ]) {
    await p.fill('#search', term)
    const href = await p.locator('.watch').first().getAttribute('href')
    assert(href.endsWith('#' + chapter), term + ' opens ' + href)
  }
  await p.fill('#search', 'Depth buffer')
  await p.locator('.watch').first().click()
  await p.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'leap', null, {
    timeout: 45000,
  })
  assert.equal(await p.locator('#inspection').inputValue(), 'depth')
  assert.equal(await p.locator('#slow').textContent(), '¼×')
  await p.click('#slow')
  assert.equal(await p.locator('#slow').textContent(), '1×')
  await p.selectOption('#inspection', 'scene')
  await shot('live')
  assert.deepEqual(errors, [])
  console.log('Search, scopes, filters, comparison, mobile layout and live camera passed.')
} finally {
  if (errors.length) console.error(errors)
  await b.close()
}

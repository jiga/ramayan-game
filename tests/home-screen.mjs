// A new regular Chrome profile lets us check installability without installing an app on the user's computer.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const origin = new URL(process.env.BASE || 'https://ramayan-game.pages.dev/').origin
const out = process.env.SAVE || 'output/app-icon/site'
mkdirSync(out, { recursive: true })
const chrome = await chromium.launchPersistentContext('', {
  channel: 'chrome',
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const page = chrome.pages()[0]
const client = await chrome.newCDPSession(page)
const report = { origin, images: [], screens: [], errors: [] }
page.on('pageerror', (e) => report.errors.push(e.message.slice(0, 200)))
page.on('console', (m) => {
  if (m.type() === 'error') report.errors.push(m.text().slice(0, 200))
})
page.setDefaultTimeout(85000)
async function read(path, type) {
  const response = await chrome.request.get(origin + path)
  assert.equal(response.status(), 200, path)
  assert.match(response.headers()['content-type'], type)
  const data = await response.body()
  assert(data.equals(readFileSync('public' + new URL(path, origin).pathname)), path + ' differs from source')
  return data
}
async function png(path, size) {
  const data = await read(path, /^image\/png/)
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(data.readUInt32BE(16), size)
  assert.equal(data.readUInt32BE(20), size)
  assert.equal(data[25], 2, 'Use opaque RGB artwork')
  report.images.push({ path, size, bytes: data.length })
}
async function screen(mode, width, height, insets) {
  await page.setViewportSize({ width, height })
  await client.send('Emulation.setSafeAreaInsetsOverride', { insets })
  const outside = await page.evaluate(({ left, top, right, bottom }) => {
    window.dispatchEvent(new Event('resize'))
    advanceTime(0)
    const issues = []
    const controls =
      '#tools button, .condition, .numbers, .beacon, .navigation button, .mobile-input button, [data-stick], .bottom-belt, .menu-copy button, #realm h1, .photo-strip, [data-photo]'
    for (const el of document.querySelectorAll(controls)) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (
        r.x < left - 0.01 ||
        r.y < top - 0.01 ||
        r.right > innerWidth - right + 0.01 ||
        r.bottom > innerHeight - bottom + 0.01
      )
        issues.push(el.dataset.button || el.dataset.photo || el.dataset.link || el.id || el.className)
    }
    return issues
  }, insets)
  assert.equal(await page.evaluate(() => JSON.parse(render_game_to_text()).mode), mode)
  report.screens.push({ mode, width, height, outside })
  await page.waitForTimeout(180)
  await page.screenshot({ path: out + '/' + mode + '-' + width + '.jpg', quality: 92 })
  assert.deepEqual(outside, [], mode + ' ' + width)
}
try {
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(origin + '/?test', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === 'title')
  const result = await client.send('Page.getAppManifest')
  assert.deepEqual(result.errors, [])
  assert.equal(result.url, origin + '/manifest.webmanifest')
  const manifest = JSON.parse(await read('/manifest.webmanifest', /^application\/(manifest\+json|json)/))
  for (const key of ['id', 'scope', 'start_url']) assert.equal(manifest[key], '/')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.name, 'Ramayan')
  assert.equal(manifest.short_name, manifest.name)
  assert.equal(manifest.theme_color, await page.locator('meta[name=theme-color]').getAttribute('content'))
  assert.equal(manifest.short_name, await page.locator('meta[name=apple-mobile-web-app-title]').getAttribute('content'))
  for (const [purpose, size] of [
    ['any', 192],
    ['any', 512],
    ['maskable', 512],
  ]) {
    const icon = manifest.icons.find((x) => x.purpose === purpose && x.sizes === size + 'x' + size)
    assert.equal(icon.type, 'image/png')
    await png(icon.src, size)
  }
  // On a 3x iPhone the Share sheet needs at least 64 points of artwork.
  const touch = page.locator('head link[rel=apple-touch-icon]')
  const path = await touch.getAttribute('href')
  const size = Number((await touch.getAttribute('sizes')).split('x')[0])
  assert(size >= 64 * 3, 'The iPhone Share sheet can inset images below 192px')
  assert.equal(await touch.getAttribute('sizes'), size + 'x' + size)
  await png(path, size)
  const preview = await page.locator('head meta[property="og:image"]').getAttribute('content')
  assert.equal(preview, new URL(path, 'https://ramayan-game.pages.dev/').href)
  assert.equal(await page.locator('head meta[property="og:title"]').getAttribute('content'), manifest.name)
  await read(await page.locator('link[rel=icon]').getAttribute('href'), /^image\/(vnd.microsoft.icon|x-icon)/)
  report.install = await client.send('Page.getInstallabilityErrors')
  assert.deepEqual(report.install.installabilityErrors, [])
  for (const mode of ['title', 'play', 'photo']) {
    if (mode === 'play') await page.tap('[data-link=begin]')
    if (mode === 'photo') await page.keyboard.press('z')
    await page.evaluate(() => advanceTime(4600))
    await screen(mode, 390, 844, { top: 59, bottom: 34, left: 0, right: 0 })
    await screen(mode, 844, 390, { top: 0, bottom: 21, left: 59, right: 59 })
  }
  assert.deepEqual(report.errors, [])
  console.log('PASS install criteria, local and remote icon bytes, dimensions, title and six phone views', origin)
} finally {
  writeFileSync(out + '/verification.json', JSON.stringify(report, null, 2))
  await chrome.close()
}

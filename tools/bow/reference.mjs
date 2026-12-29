// Compare the actual canvas with the original art at the same size, before JPEG encoding or a layout crop.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const local = (file) => pathToFileURL(resolve(file)).href
const data = (file) => readFileSync(file).toString('base64')
const target = process.env.SAVE || 'public'
const folder = 'output/actor-next/reference'
const gameURL = process.env.BASE || local('dist/index.html')
mkdirSync(target, { recursive: true })
mkdirSync(folder, { recursive: true })
const file = target + '/Rama-study.html'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 900, height: 1350 }, offline: gameURL.startsWith('file:') })
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(gameURL + '?test#bow')
  await page.waitForFunction(
    () => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'bow',
    null,
    { timeout: 90000 },
  )
  const frame = await page.evaluate(() => {
    // Reproduce the actual motion and exposure history of frame 92 of the 60 fps clip.
    for (let frame = 0; frame < 92; frame++) window.advanceTime(1000 / 60)
    const s = JSON.parse(window.render_game_to_text())
    const pixels = document.querySelector('#world').toDataURL('image/png').split(',')[1]
    return { pixels, view: s.framing, charge: s.charge, time: s.wallTime, shots: s.shots, lives: s.lives }
  })
  assert.equal(frame.view, 'side')
  assert.equal(frame.charge, 1)
  assert.equal(frame.shots, 0)
  assert.equal(frame.lives, 3)
  assert.equal(frame.time.toFixed(2), '1.53')
  writeFileSync(folder + '/draw.png', Buffer.from(frame.pixels, 'base64'))
  const markup = readFileSync('tools/bow/reference.html', 'utf8')
    .replace('GAME_FILE', frame.pixels)
    .replace('ART_FILE', data('tools/bow/reference.webp'))
    .replace('FONT_FILE', data('node_modules/@fontsource/cinzel/files/cinzel-latin-600-normal.woff2'))
  const license = readFileSync('node_modules/@fontsource/cinzel/LICENSE', 'utf8').replace(/[ \t]+$/gm, '')
  writeFileSync(file, markup + '\n<!--\n' + license + '\n-->\n')
  await page.goto(local(file))
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((i) => i.decode()))
    await document.fonts.ready
  })
  assert.deepEqual(await page.evaluate(() => [...document.images].map((i) => [i.naturalWidth, i.naturalHeight])), [
    [900, 1350],
    [900, 1350],
  ])
  assert.equal(await page.evaluate(() => document.querySelector('#game').src.split(',')[1]), frame.pixels)
  assert.equal(
    await page.evaluate(() => document.querySelector('#original').src.split(',')[1]),
    data('tools/bow/reference.webp'),
  )
  const mode = (name) => page.locator('[data-select="' + name + '"]').click()
  for (const name of ['original', 'game', 'difference', 'split']) {
    await mode(name)
    await page.waitForSelector('figure[data-view="' + name + '"]')
  }
  const stats = await page.evaluate(() => ({ ...document.querySelector('canvas').dataset }))
  assert(Number.isFinite(+stats.mean) && +stats.mean >= 0 && +stats.mean <= 255)
  console.log('900 × 1350 RGB comparison', stats)
  const input = page.locator('input')
  for (const [width, height] of [
    [1440, 900],
    [675, 801],
    [390, 844],
    [320, 568],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height })
    const rect = await input.boundingBox()
    await page.mouse.move(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width * 0.24, rect.y + rect.height * 0.5)
    await page.mouse.up()
    assert(Math.abs(Number(await input.inputValue()) - 240) < 45)
    await input.press('ArrowRight')
    await mode('split')
    assert.equal(await input.inputValue(), '500')
    const geometry = await page.evaluate(() => {
      const zones = ['header', 'figure', 'nav', 'p'].map((key) => document.querySelector(key).getBoundingClientRect())
      return [
        document.documentElement.scrollWidth > innerWidth,
        document.documentElement.scrollHeight > innerHeight,
        zones.some((a, i) =>
          zones.slice(i + 1).some((b) => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom),
        ),
      ]
    })
    assert.deepEqual(geometry, [false, false, false], width + ' × ' + height)
    await page.screenshot({ path: folder + '/' + width + '.jpg', quality: 88 })
  }
  // The same comparison must show a black frame for identical inputs. Also test a known colour change.
  for (const [source, targetColor, expected, matches] of [
    ['#19405d', '#19405d', [0, 0, 0], 900 * 1350],
    ['#000000', '#ffffff', [255, 255, 255], 0],
    ['#101e23', '#160020', [6, 30, 3], 0],
  ]) {
    await page.reload()
    await page.evaluate(
      async (colors) => {
        const pixel = document.createElement('canvas')
        pixel.width = 900
        pixel.height = 1350
        const brush = pixel.getContext('2d')
        for (const [index, image] of Array.from(document.images).entries()) {
          brush.fillStyle = colors[index]
          brush.fillRect(0, 0, pixel.width, pixel.height)
          image.src = pixel.toDataURL()
          await image.decode()
        }
      },
      [source, targetColor],
    )
    await mode('difference')
    await page.waitForSelector('figure[data-view="difference"]')
    const area = await page.locator('canvas').boundingBox()
    await page.mouse.move(area.x + area.width * 0.4, area.y + area.height * 0.6)
    const sample = await page.locator('p').innerText()
    assert(sample.includes('Art ' + targetColor) && sample.includes('3D ' + source), sample)
    await page.mouse.move(0, 0)
    assert((await page.locator('p').innerText()).includes(matches.toLocaleString('en-US') + ' of 1,215,000'))
    const result = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const [r, g, b] = canvas.getContext('2d').getImageData(461, 734, 1, 1).data
      return { rgb: [r, g, b], mean: +canvas.dataset.mean, matches: +canvas.dataset.matches }
    })
    assert.deepEqual(result, { rgb: expected, mean: expected.reduce((a, b) => a + b, 0) / 3, matches })
  }
  console.log('Identical pixels, opposite colours and known RGB differences passed.')
  // Open the frame at the size of the player's annotated comparison.
  await page.setViewportSize({ width: 752, height: 992 })
  await page.goto(local(file) + '?view=game')
  assert.equal(await page.locator('figure').getAttribute('data-view'), 'game')
  assert.equal(await page.locator('[data-select="game"]').getAttribute('aria-pressed'), 'true')
  await mode('split')
  assert.equal(await page.locator('#split').isEnabled(), true)
  assert.deepEqual(errors, [])
  if (!process.env.SAVE) copyFileSync(file, 'dist/Rama-study.html')
  console.log('Four views and six window sizes passed. The game frame is identical to the captured PNG.')
} finally {
  await browser.close()
}
